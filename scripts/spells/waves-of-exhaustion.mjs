import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {buttons} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {feetLabel, sceneFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "wavesOfExhaustion";
let macro = "mmmWavesOfExhaustion", castId = "utilityWavOfExhI", waveId = "addWavOfGraLig1I";
let title = "Waves of Exhaustion", waveName = "Wave of Gray Light";
let path = "flags." + mod + "." + identifier, exhaustion = "system.attributes.exhaustion";
let state = focus => focus?.flags?.[mod]?.[identifier];
let present = focus => focus?.active && focus.parent.effects.get(focus.id) === focus;
let resolve = uuid => uuid ? fromUuidSync(uuid, {strict: false}) : undefined;
let handled = new WeakSet(), waves = new WeakMap(), queue;
let serialize = task => (queue ??= new foundry.utils.Semaphore(1)).add(task);

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {}, next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

function media(item, card) {
    let get = key => chrisPremades.utils.itemUtils.getConfig(item, key);
    if (!get("playAnimation")) return null;
    let ratio = key => Math.clamp(Number(get(key)) / 100, 0, 1);
    let data = {opacity: ratio("opacity"), auraOpacity: ratio("auraOpacity"), volume: ratio("volume"),
        blind: !!card?.blind, whisper: Array.from(card?.whisper ?? [])};
    for (let phase of ["nimbus", "wave", "drain"]) {
        data[phase] = get(phase + "File")?.trim();
        data[phase + "Sound"] = get(phase + "Sound")?.trim();
    }
    return data;
}

async function play(focus, phase, source, other, card, audio = true) {
    let settings = state(focus)?.media;
    if (!settings || !source || !globalThis.Sequence || !present(focus)) return;
    try {
        let hidden = settings.blind || card?.blind || source.document.hidden || other?.document?.hidden;
        let users = hidden ? game.users.filter(user => user.isGM).map(user => user.id) :
            [settings.whisper, card?.whisper].filter(list => list?.length)
                .reduce((ids, list) => ids ? ids.filter(id => list.includes(id)) : [...list], null);
        if (!hidden && users && !users.includes(game.user.id)) users.push(game.user.id);
        if (users?.length === 0) return;
        let aura = phase === "nimbus", file = settings[phase], sound = settings[phase + "Sound"];
        let sequence = new Sequence(), ready = false, opacity = aura ? settings.auraOpacity : settings.opacity;
        if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
            let part = sequence.effect().file(file).opacity(opacity).filter("ColorMatrix", {saturate: -1, brightness: 1.25});
            if (aura) {
                part.origin(focus.uuid).attachTo(source, {bindAlpha: true}).scaleToObject(1.8).belowTokens()
                    .fadeIn(400).fadeOut(500).persist().tieToDocuments([focus, source.document]);
            } else if (phase === "wave") {
                let angle = other.direction * Math.PI / 180;
                let pixels = other.distance * canvas.dimensions.distancePixels;
                part.atLocation(source).stretchTo({x: other.x + pixels * Math.cos(angle), y: other.y + pixels * Math.sin(angle)});
            } else part.atLocation(other).scaleToObject(1.6);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (sound && audio && settings.volume) {
            let part = sequence.sound().file(sound).volume(settings.volume);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (ready) await sequence.play();
    } catch (error) {
        console.warn("Waves of Exhaustion media unavailable", error);
    }
}

function feature(item, focus, dc) {
    let activity = {
        _id: waveId, type: "save", name: waveName, activation: {type: "action", value: 1, override: true},
        consumption: {spellSlot: false, targets: [], scaling: {allowed: false}},
        duration: {units: "inst", concentration: false, override: true},
        range: {units: "self", override: true},
        target: {override: true, prompt: true, affects: {type: "creature", choice: false, special: "-self"},
            template: {type: "cone", size: "60", units: "ft", contiguous: false}},
        save: {ability: ["con"], dc: {formula: String(dc), calculation: ""}},
        damage: {onSave: "none", parts: []}, effects: [],
        midiProperties: {confirmTargets: "never", autoTargetType: "any", autoTargetAction: "wallsBlock",
            magicEffect: true, otherActivityCompatible: false, forceConsumeDialog: "never"}
    };
    return {name: waveName, type: "feat", img: item.img,
        system: {type: {value: "spellFeature"}, identifier: "wave-of-gray-light", source: {rules: "2024"},
            activities: {[waveId]: activity}},
        flags: {dnd5e: {dependentOn: focus.uuid},
            [cpr]: {macros: {midi: {item: [macro]}}, activityIdentifiers: {grayLight: waveId}, spellActivities: ["grayLight"]},
            autoanimations: {isEnabled: false, isCustomized: false, fromAmmo: false, version: 5}}};
}

function focusFor(item) {
    let focus = resolve(item?.flags?.dnd5e?.dependentOn);
    if (present(focus) && focus.parent.uuid === item.actor?.uuid && state(focus)?.action === item.id) return focus;
}

async function establish({workflow}) {
    if (workflow.aborted || workflow.activity.id !== castId || handled.has(workflow)) return;
    handled.add(workflow);
    let {item, actor, token, chatCard} = workflow;
    let id = chatCard?.getFlag("dnd5e", "use.concentrationId");
    let {effectUtils, itemUtils, genericUtils} = chrisPremades.utils;
    let focus = id ? actor.effects.get(id) : effectUtils.getConcentrationEffect(actor, item);
    let dc = Number(itemUtils.getSaveDC(item));
    if (!token || !present(focus) || focus.flags.dnd5e?.activity?.id !== castId || !Number.isFinite(dc) || dc <= 0) {
        ui.notifications.warn("Waves of Exhaustion needs a caster token, spell save DC and active concentration.");
        return;
    }
    if (state(focus)) return;
    let [action] = await itemUtils.createItems(actor, [feature(item, focus, dc)]);
    if (!action) return ui.notifications.warn("Could not grant Wave of Gray Light.");
    if (!present(focus)) return genericUtils.remove(action);
    try {
        await focus.update({[path]: {action: action.id, source: token.document.uuid, dc, media: media(item, chatCard),
            targets: [], cards: []}});
    } catch (error) {
        await genericUtils.remove(action);
        throw error;
    }
    void play(focus, "nimbus", token, undefined, chatCard);
}

function current(focus, token) {
    return present(focus) && token && !token.destroyed && token.document.parent === canvas.scene &&
        token.document.uuid === state(focus)?.source;
}

async function aim({activity, token, config, dialog}) {
    if (activity.id !== waveId) return;
    let focus = focusFor(activity.item);
    let valid = () => current(focus, token) && !config.workflow.aborted;
    if (!valid()) {
        ui.notifications.warn("Wave of Gray Light requires the concentrating caster on the active scene.");
        return true;
    }
    let session = {userId: game.user.id, actorName: token.name, rollMode: "gmroll", valid};
    let answer = await buttons(session, waveName,
        `<p>Aim a <strong>${feetLabel(60)} cone</strong> from your space. Move the pointer to turn it and click to release the wave.</p>
        <p>Creatures that fail a <strong>DC ${state(focus).dc} Constitution save</strong> gain one temporary Exhaustion level, up to four.</p>`,
        [["Aim the wave", "aim"], ["Cancel", "decline"]],
        {reaction: {feature: identifier, stage: "wave", img: activity.item.img}});
    if (answer !== "aim" || !valid()) return true;
    waves.set(config.workflow, {focus});
    dialog.configure = false;
    config.create ??= {};
    config.create.measuredTemplate = true;
    config.workflow.workflowOptions.ignoreUserTargets = true;
}

function origin(token) {
    return {x: token.center.x, y: token.center.y, elevation: token.document.elevation};
}

Hooks.on("dnd5e.createActivityTemplate", (activity, templates) => {
    if (activity.id !== waveId) return;
    let focus = focusFor(activity.item), token = resolve(state(focus)?.source)?.object;
    if (!current(focus, token)) return;
    for (let template of templates) {
        template.document.updateSource({...origin(token), distance: sceneFeet(canvas.scene, 60)});
        template.getSnappedPosition = point => ({...origin(token),
            direction: (Math.atan2(point.y - token.center.y, point.x - token.center.x) * 180 / Math.PI + 360) % 360});
    }
});

Hooks.on("preCreateMeasuredTemplate", doc => {
    if (doc.t !== "cone" || !doc.flags.dnd5e?.origin?.endsWith("." + waveId)) return;
    let item = resolve(doc.flags.dnd5e.item);
    if (!item?.system.activities.has(waveId)) return;
    let focus = focusFor(item), token = resolve(state(focus)?.source)?.object;
    if (!current(focus, token)) return false;
    doc.updateSource(origin(token));
});

Hooks.on("dnd5e.postUseActivity", (activity, {workflow}, results) => {
    if (activity.id !== waveId || !waves.has(workflow)) return;
    if (!results.templates?.flat().length) {
        workflow.expectedTemplateCount = 0;
        workflow.aborted = true;
    }
});

async function emitWave({workflow}) {
    let wave = waves.get(workflow);
    if (!wave || workflow.aborted || wave.sent) return;
    let {focus} = wave, token = workflow.token;
    let doc = resolve(workflow.templateUuids?.[0]);
    if (!current(focus, token) || !doc?.object || doc.t !== "cone" || doc.parent !== canvas.scene ||
        Math.hypot(doc.x - token.center.x, doc.y - token.center.y) > 1) {
        workflow.aborted = true;
        ui.notifications.warn("The wave needs a cone originating at the concentrating caster.");
        return;
    }
    wave.sent = true;
    let targets = [...workflow.targets].filter(t => t !== token && t.actor?.system.isCreature && MidiQOL.isTargetable(t));
    workflow.setTargets(new Set(targets));
    await chrisPremades.utils.genericUtils.updateTargets(targets);
    void play(focus, "wave", token, doc, workflow.chatCard);
}

let entries = actor => actor.flags?.[mod]?.waveLevels ?? [];
let amount = actor => actor._source?.system?.attributes?.exhaustion ?? actor.system.attributes.exhaustion;
let levelPath = "flags." + mod + ".waveLevels";
let removePath = "flags." + mod + ".-=waveLevels";

Hooks.on("preUpdateActor", (actor, changes) => {
    let levels = entries(actor);
    if (!levels.length) return;
    let next = foundry.utils.getProperty(changes, exhaustion);
    if (!Number.isFinite(next) || next >= amount(actor) || foundry.utils.getProperty(changes, levelPath) !== undefined ||
        foundry.utils.getProperty(changes, removePath) !== undefined) return;
    let keep = Math.max(0, Math.min(next, levels.length - (amount(actor) - next)));
    foundry.utils.setProperty(changes, keep ? levelPath : removePath, keep ? levels.slice(0, keep) : null);
});

async function applyWave(sender, {cardId, failures}) {
    let card = game.messages.get(cardId);
    let activity = card?.getAssociatedActivity(), item = activity?.item;
    if (activity?.id !== waveId || !Array.isArray(failures) ||
        (game.users.activeGM && game.user.id !== game.users.activeGM.id) ||
        card.getAssociatedActor()?.uuid !== item.actor?.uuid || !ownsActor(sender, item.actor) ||
        (!sender.isGM && card.author?.id !== sender.id)) return;
    let focus = focusFor(item), data = state(focus);
    if (!data || data.cards.includes(cardId)) return [];
    let source = resolve(data.source), saved = card.getFlag("midi-qol", "saveUuids") ?? [];
    let failed = card.getFlag("midi-qol", "failedSaveUuids");
    if (!source || source.actor?.uuid !== item.actor.uuid || !Array.isArray(failed) ||
        focus.flags.dnd5e?.activity?.id !== castId || card.getFlag("midi-qol", "sourceActorUuid") !== item.actor.uuid) return;
    let recipients = new Map();
    for (let uuid of new Set(failures)) {
        if (!failed.includes(uuid) || saved.includes(uuid) || uuid === source.uuid) continue;
        let doc = resolve(uuid), actor = doc?.actor;
        if (!actor?.system.isCreature || !actor.isOwner || doc.parent !== source.parent || recipients.has(actor.uuid) ||
            chrisPremades.utils.actorUtils.checkTrait(actor, "ci", "exhaustion")) continue;
        let total = amount(actor);
        if (Number.isInteger(total) && total >= 0 && total < 4) recipients.set(actor.uuid, doc);
    }
    await focus.update({[path + ".cards"]: [...data.cards, cardId],
        [path + ".targets"]: [...new Set([...data.targets, ...recipients.keys()])]});
    let gained = [];
    for (let doc of recipients.values()) {
        if (!present(focus)) break;
        let actor = doc.actor, total = amount(actor);
        if (total >= 4 || chrisPremades.utils.actorUtils.checkTrait(actor, "ci", "exhaustion")) continue;
        let levels = entries(actor).slice(0, total);
        try {
            await actor.update({[exhaustion]: total + 1, [levelPath]: [...levels, focus.uuid]});
            gained.push(doc.uuid);
        } catch (error) {
            console.warn(title, error);
            ui.notifications.warn("Check the failed save for " + foundry.utils.escapeHTML(doc.name) + ". Exhaustion could not be applied.");
        }
    }
    return gained;
}

registerRequest(identifier, (sender, payload) => serialize(() => applyWave(sender, payload)));

async function drain({workflow}) {
    let wave = waves.get(workflow);
    if (!wave?.sent || wave.resolved || workflow.aborted || !present(wave.focus)) return;
    wave.resolved = true;
    let failures = [...workflow.failedSaves].filter(t => workflow.targets.has(t) && !workflow.saves.has(t) &&
        t.actor?.system.isCreature && Number.isFinite(workflow.tokenSaves?.[t.document.uuid]?.total)).map(t => t.document.uuid);
    if (!failures.length) return;
    try {
        await workflow.performThrottledUpdate(workflow.chatCard, {}, true);
        let gained = await requestUser(game.users.activeGM?.id ?? game.user.id, identifier, {cardId: workflow.chatCard.id, failures});
        if (!gained) return ui.notifications.warn("Could not confirm Wave of Gray Light. Check the failed saves.");
        for (let [index, uuid] of gained.entries()) {
            let token = resolve(uuid)?.object;
            if (token) void play(wave.focus, "drain", workflow.token, token, workflow.chatCard, index === 0);
        }
    } catch (error) {
        console.warn(title, error);
        ui.notifications.warn("Check the failed saves for Wave of Gray Light. Exhaustion could not be confirmed.");
    }
}

async function release(focus) {
    let data = state(focus);
    let action = focus.parent.items.get(data.action);
    if (focus.disabled) {
        if (action?.flags.dnd5e?.dependentOn === focus.uuid) await action.delete().catch(error => console.warn(title, error));
        if (data.media && globalThis.Sequencer?.EffectManager) {
            void Sequencer.EffectManager.endEffects({origin: focus.uuid});
        }
    }
    for (let uuid of data.targets) {
        let actor = resolve(uuid);
        if (!actor?.isOwner || !entries(actor).includes(focus.uuid)) continue;
        let levels = entries(actor), remaining = levels.filter(id => id !== focus.uuid);
        let total = Math.max(0, amount(actor) - (levels.length - remaining.length));
        try {
            await actor.update({[exhaustion]: total, [remaining.length ? levelPath : removePath]: remaining.length ? remaining : null});
        } catch (error) {
            console.warn(title, error);
            ui.notifications.warn("Check temporary Exhaustion on " + foundry.utils.escapeHTML(actor.name) + ".");
        }
    }
}

function end(focus) {
    if (!state(focus) || (game.users.activeGM ? game.user.id !== game.users.activeGM.id : !focus.parent.isOwner)) return;
    return serialize(() => release(focus));
}

Hooks.on("deleteActiveEffect", end);
Hooks.on("updateActiveEffect", (focus, changes) => {
    if (changes.disabled === true) return end(focus);
});

registerItemMacros({
    identifier: macro, name: title,
    midi: {item: [
        {pass: "preTargeting", priority: 50, macro: aim},
        {pass: "preambleComplete", priority: 50, macro: emitWave},
        {pass: "savesComplete", priority: 50, macro: drain},
        {pass: "rollFinished", priority: 50, macro: establish}
    ]}
});
