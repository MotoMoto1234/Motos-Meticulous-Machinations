import {applySpellCurse} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {ask, buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {feetLabel, rangeInFeet, sceneFeet, withinFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "weaveDetonation";
let title = "Weave Detonation", activityId = "saveWeaveDetonaI", templateId = "weaveD20Burden01";
let casts = new WeakMap(), turns = new WeakMap();
let state = effect => effect?.flags?.[mod]?.[identifier];
let active = effect => effect.active && effect.parent.effects.get(effect.id) === effect;
let managed = activity => activity?.id === activityId && activity.item.flags?.[cpr]?.info?.identifier === identifier;
let banner = (img, stage) => ({feature: identifier, stage, img});
let setting = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let ratio = (item, key) => Math.clamp(Number(setting(item, key)) / 100, 0, 1);

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {}, next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

async function visualize(item, area, target, effect) {
    if (!globalThis.Sequence) return;
    try {
        if (!setting(item, "playAnimation") || (effect && !setting(item, "gmIndicators"))) return;
        let file = setting(item, effect ? "markerFile" : "threadFile")?.trim();
        let opacity = ratio(item, effect ? "markerOpacity" : "opacity");
        if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
        let sequence = new Sequence();
        if (effect) {
            let users = game.users.filter(user => user.isGM).map(user => user.id);
            if (!users.length || !active(effect) || target.destroyed) return;
            sequence.effect().file(file).origin(effect.uuid).attachTo(target, {bindAlpha: true})
                .scaleToObject(1.35).belowTokens().opacity(opacity).fadeIn(350).fadeOut(400)
                .forUsers(users).persist().tieToDocuments([effect, target.document]);
        } else {
            let radius = area.distance * canvas.dimensions.distancePixels;
            let center = {x: area.x, y: area.y};
            for (let i = 0; i < 6; i++) {
                let angle = i * Math.PI / 3 + 0.25;
                let end = {x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle)};
                sequence.effect().file(file).atLocation(center).stretchTo(end).tint(i % 2 ? 0xe3b1ff : 0xffd79a)
                    .opacity(opacity).delay(i * 55).fadeOut(350).locally();
            }
        }
        await sequence.play();
    } catch (error) {
        console.warn("Weave Detonation private effects unavailable", error);
    }
}

function prepare({activity, token, config, dialog}) {
    if (activity.id !== activityId) return;
    if (!token || !canvas.ready || canvas.scene !== token.document.parent) {
        ui.notifications.warn("Place the caster on the active scene before using Weave Detonation.");
        return true;
    }
    let workflow = config.workflow;
    if (casts.has(workflow)) return;
    casts.set(workflow, {token, scene: canvas.scene, previous: [...game.user.targets]});
    config.create = {...config.create, measuredTemplate: true};
    foundry.utils.setProperty(dialog, "options.display.create.measuredTemplate", false);
    workflow.workflowOptions.targetConfirmation = "never";
}

Hooks.on("dnd5e.preCreateActivityTemplate", (activity, data) => {
    if (!managed(activity)) return;
    data.hidden = true;
    data.distance = sceneFeet(canvas.scene, 20) + 1e-6;
});

Hooks.on("dnd5e.postUseActivity", (activity, {workflow}, results) => {
    if (!managed(activity) || !casts.has(workflow)) return;
    if (!results.templates?.flat().length) workflow.expectedTemplateCount = 0;
});

function legalPoint(workflow, cast, area) {
    let {token, scene} = cast;
    if (!canvas.ready || token.destroyed || canvas.scene !== scene || !scene.tokens.has(token.id) ||
        !area?.object || area.parent !== scene || area.t !== "circle") return false;
    let distance = workflow.chatCard?.getFlag(mod, "distantSpellRange") ?? workflow.activity.range;
    let range = rangeInFeet(distance, 60);
    let centers = chrisPremades.utils.tokenUtils.getTokenCenterPoints(token.document);
    let point = {x: area.x, y: area.y};
    let height = (area.elevation ?? 0) - (token.document.elevation ?? 0);
    return (centers.length ? centers : [token.center]).some(center =>
        withinFeet(Math.hypot(canvas.grid.measurePath([center, point]).distance, height), range, scene)) &&
        ((token.center.x === point.x && token.center.y === point.y) || !token.checkCollision(point, {type: "move", mode: "any"}));
}

function occupants(area) {
    let targets = MidiQOL.computeTargetsFromTemplates([area.uuid], undefined, false, "any", "wallsBlock");
    return targets.filter(t => !t.destroyed && t.actor?.system.isCreature && MidiQOL.isTargetable(t));
}

async function cancel(workflow, cast, reason) {
    if (reason) ui.notifications.warn(reason);
    workflow.aborted = true;
    await workflow.refundConsumption();
    if (canvas.scene === cast.scene) {
        await chrisPremades.utils.genericUtils.updateTargets(cast.previous.filter(t => !t.destroyed && cast.scene.tokens.has(t.id)));
    }
    return false;
}

async function select(workflow, cast) {
    let uuid = workflow.templateUuids?.[0];
    let area = uuid && fromUuidSync(uuid, {strict: false});
    if (!legalPoint(workflow, cast, area)) {
        let range = workflow.chatCard?.getFlag(mod, "distantSpellRange") ?? workflow.activity.range;
        return cancel(workflow, cast, area ? "Choose an unblocked point within " + feetLabel(rangeInFeet(range, 60)) + "." : undefined);
    }
    let level = Number(workflow.spellLevel || chrisPremades.utils.workflowUtils.getCastLevel(workflow));
    let limit = Number.isInteger(level) && level >= 4 && level <= 9 ? 5 * (level - 3) : 0;
    let {x, y, elevation} = area;
    let valid = () => !workflow.aborted && legalPoint(workflow, cast, area) &&
        area.x === x && area.y === y && area.elevation === elevation;
    let session = {userId: game.user.id, actorName: workflow.actor.name, valid, rollMode: "gmroll"};
    let targets = occupants(area), chosen = new Set(), feedback = "";
    while (limit && targets.length && valid()) {
        let rows = targets.map((t, index) => {
            let visible = game.user.isGM || t.isVisible || t === cast.token;
            let label = visible ? foundry.utils.escapeHTML(t.name) : "Unseen creature " + (index + 1);
            return {name: t.id, label, options: {image: visible ? t.document.texture?.src : undefined, isChecked: chosen.has(t.id)}};
        });
        let answer = await ask(session, {
            title, reaction: banner(workflow.item.img, "exclude"), buttons: "okCancel",
            content: `<p>Level ${level} · Select up to <strong>${limit} creatures</strong> to exclude from the sphere. Leave every portrait unchecked to spare no one.</p>
                <p>Unchecked creatures make a Wisdom save. Cancel to stop the cast and refund its cost.</p>${feedback}`,
            inputs: [["checkbox", rows, {displayAsRows: true}]]
        });
        if (!answer?.buttons || !valid()) return cancel(workflow, cast);
        chosen = new Set(targets.filter(t => answer[t.id] === true).map(t => t.id));
        let current = occupants(area);
        if (targets.length !== current.length || targets.some(t => !current.includes(t))) {
            feedback = "<p><strong>The creatures inside the sphere changed. Review your choices.</strong></p>";
            targets = current;
            continue;
        }
        if (chosen.size <= limit) break;
        feedback = `<p><strong>You selected ${chosen.size}. Uncheck ${chosen.size - limit} to continue.</strong></p>`;
    }
    if (!valid()) return cancel(workflow, cast);
    cast.area = area;
    cast.recipients = new Set(targets.filter(t => !chosen.has(t.id)));
    workflow.setTargets(cast.recipients);
    workflow.workflowOptions.ignoreUserTargets = true;
    await chrisPremades.utils.genericUtils.updateTargets(cast.recipients);
    workflow.targetDescriptors = dnd5e.utils.getTargetDescriptors();
    await workflow.activity.setupCanSeeSense({workflow});
}

Hooks.on("midi-qol.preValidateRoll", workflow => {
    let cast = casts.get(workflow);
    if (!cast || workflow.aborted) return;
    cast.pending ??= select(workflow, cast).catch(error => {
        console.warn(title, error);
        return cancel(workflow, cast, "Weave Detonation could not confirm its area. The cast was cancelled.");
    });
    return cast.pending;
});

async function unravel({workflow}) {
    let cast = casts.get(workflow);
    if (!cast?.recipients || cast.played || workflow.aborted) return;
    cast.played = true;
    let targets = new Set([...workflow.targets].filter(t => cast.recipients.has(t) && !t.destroyed));
    workflow.setTargets(targets);
    await chrisPremades.utils.genericUtils.updateTargets(targets);
    void visualize(workflow.item, cast.area);
}

for (let event of ["preCreateActiveEffect", "preUpdateActiveEffect", "preDeleteActiveEffect"]) {
    Hooks.on(event, (effect, data, options) => {
        if (!state(effect)) return;
        let context = event === "preDeleteActiveEffect" ? data : options;
        context.animate = false;
    });
}

async function bind({workflow}) {
    let cast = casts.get(workflow);
    if (!cast?.recipients || cast.resolved || workflow.aborted) return;
    cast.resolved = true;
    let {item, chatCard, failedSaves, saves, targets, tokenSaves} = workflow;
    let template = item.effects.get(templateId);
    if (!template) return ui.notifications.warn("Reapply the Weave Detonation Medkit to restore the timed effect.");
    let seen = new Set();
    for (let target of failedSaves) {
        let uuid = target.document.uuid;
        if (workflow.aborted || !cast.recipients.has(target) || !targets.has(target) || saves.has(target) ||
            !target.actor?.system.isCreature || seen.has(target.actor.uuid) || !cast.scene.tokens.has(target.id) ||
            !Number.isFinite(tokenSaves?.[uuid]?.total)) continue;
        seen.add(target.actor.uuid);
        let dc = Number(workflow.targetSaveDetails?.[uuid]?.rollDC ?? workflow.activity.save.dc.value);
        if (!Number.isFinite(dc) || dc <= 0) {
            ui.notifications.warn("Weave Detonation needs a valid spell save DC. Check the failed save.");
            continue;
        }
        let data = template.toObject();
        delete data._id;
        delete data._stats;
        data.img = null;
        data.origin = item.uuid;
        data.duration = {seconds: 60};
        data.flags[mod] = {[identifier]: {dc, target: uuid, item: item.uuid, img: item.img,
            private: !!chatCard?.whisper?.length, blind: !!chatCard?.blind}};
        applySpellCurse(item, data);
        try {
            let effect = await chrisPremades.utils.effectUtils.createEffect(target.actor, data,
                {identifier: "weaveDetonationBound", rules: "modern", animate: false});
            if (!effect) throw new Error("No effect created");
            void visualize(item, null, target, effect);
        } catch (error) {
            console.warn(title, error);
            ui.notifications.warn("Weave Detonation could not apply one of the failed saves. Check the spell card.");
        }
    }
}

async function repeat({trigger: {entity, token, previousRound, previousTurn}}) {
    let combat = game.combat;
    if (!state(entity) || !combat?.started || !token || token.actor !== entity.parent) return;
    let {round, turn} = combat;
    let key = [combat.id, previousRound, previousTurn].join("/");
    let effects = token.actor.effects.filter(effect => state(effect)?.target === token.document.uuid &&
        active(effect) && turns.get(effect) !== key);
    for (let effect of effects) turns.set(effect, key);
    for (let [index, effect] of effects.entries()) {
        let valid = () => active(effect) && game.combat === combat && combat.started && combat.round === round &&
            combat.turn === turn && token.document.parent.tokens.has(token.id);
        if (!valid()) continue;
        let label = effects.length > 1 ? `<p>Cast ${index + 1} of ${effects.length} · Each success ends only its own effect.</p>` : "";
        await repeatSave(effect, token, valid, label);
    }
}

async function repeatSave(effect, token, valid, label) {
    let data = state(effect);
    let session = promptSession(effect.parent, valid);
    let settings = MidiQOL.configSettings();
    let blind = data.blind || token.document.hidden || settings.rollSavesBlind?.some(k => k === "all" || k === "wis");
    let privateRoll = data.private || (settings.autoCheckSaves && settings.autoCheckSaves !== "allShow");
    if (token.document.hidden) session.userId = game.users.activeGM?.id;
    session.rollMode = blind ? "blindroll" : privateRoll ? "gmroll" : "publicroll";
    let answer = await buttons(session, title,
        label + "<p>Make a <strong>Wisdom saving throw</strong> to end this effect? Its Disadvantage still applies to this save. Advantage can cancel it.</p>",
        [["Roll Wisdom save", "save"], ["Skip this turn", "pass"]], {reaction: banner(data.img, "repeat")});
    if (answer !== "save" || !valid()) return;
    let rolls = await MidiQOL.socket().executeAsUser("rollAbility", session.userId, {
        saveDetails: {actorUuid: effect.parent.uuid, rollType: "save", rollAbilities: ["wis"], rollDC: data.dc,
            isMagicSave: true, saveItemUuid: data.item, disadvantage: true},
        displayOptions: {chatMessage: true, fastForward: true, rollMode: session.rollMode}
    });
    let roll = rolls?.[0];
    if (!valid() || !Number.isFinite(roll?.total)) return;
    let success = roll.total >= data.dc;
    if (MidiQOL.checkRule("criticalSaves")) {
        if (roll.isCritical) success = true;
        if (roll.isFumble) success = false;
    }
    if (success) await chrisPremades.utils.genericUtils.remove(effect);
}

registerItemMacros({
    identifier: "mmmWeaveDetonation", name: title,
    midi: {item: [
        {pass: "preTargeting", priority: 50, macro: prepare},
        {pass: "preambleComplete", priority: 50, macro: unravel},
        {pass: "savesComplete", priority: 50, macro: bind}
    ]},
    combat: [{pass: "turnEnd", priority: 50, macro: repeat}]
});
