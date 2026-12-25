import {applySpellCurse} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient} from "../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "angrbodasFury";
let macro = "mmmAngrbodasFury", casts = new WeakMap(), turns = new WeakMap(), ended = new WeakSet();
let state = effect => effect.flags?.[mod]?.fury;
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let banner = (document, stage) => ({feature: identifier, stage, img: document.img});
let label = type => game.i18n.localize(CONFIG.DND5E.damageTypes[type].label);

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

function validTarget(workflow, target) {
    return !workflow.aborted && workflow.targets.size === 1 && workflow.targets.has(target) &&
        target.actor?.system.isCreature && target.document.parent.tokens.has(target.id) &&
        (!workflow.token || MidiQOL.checkActivityRange(workflow.activity, workflow.token, workflow.targets, false).result !== "fail");
}

async function choose({workflow}) {
    if (workflow.activity.id !== "saveAngrboFuryII" || casts.has(workflow)) return;
    if (requireRecipient({workflow})) return true;
    let target = workflow.targets.first();
    let valid = () => validTarget(workflow, target);
    if (!valid()) {
        ui.notifications.warn("Choose one creature within range of Angrboda’s Fury.");
        return true;
    }
    let options = Object.entries(CONFIG.DND5E.damageTypes)
        .filter(([key]) => !["none", "midi-none"].includes(key) && !Object.hasOwn(CONFIG.DND5E.healingTypes, key))
        .map(([key, type]) => [label(key), key, {image: type.icon}]);
    let choice = await buttons(promptSession(workflow.actor, valid), workflow.item.name,
        "<p>On a failed Wisdom save, the creature becomes vulnerable to the chosen damage. If immune, it takes normal damage instead.</p>",
        [...options, ["Cancel casting", "cancel"]], {reaction: banner(workflow.item, "choose")});
    if (!valid() || !options.some(([, key]) => key === choice)) return true;
    casts.set(workflow, {type: choice, target});
}

function media(item, type, workflow, target) {
    if (!config(item, "playAnimation")) return;
    let card = workflow.chatCard, users;
    if (card?.blind || workflow.token?.document.hidden || target.document.hidden) users = game.users.filter(u => u.isGM).map(u => u.id);
    else if (card?.whisper?.length) users = [...new Set([...card.whisper, game.user.id])];
    let ratio = key => Math.clamp(Number(config(item, key)) / 100, 0, 1);
    return {
        impact: config(item, type + "File") ?? config(item, "otherFile"),
        curse: config(item, "curseFile"), release: config(item, "releaseFile"),
        opacity: ratio("opacity"), curseOpacity: ratio("curseOpacity"), volume: ratio("volume"),
        impactSound: config(item, "impactSound"), releaseSound: config(item, "releaseSound"), users
    };
}

async function play(effect, token, phase) {
    let settings = state(effect)?.media;
    if (!settings || !globalThis.Sequence || !token) return;
    try {
        let users = token.document.hidden ? game.users.filter(u => u.isGM).map(u => u.id) : settings.users;
        if (users?.length === 0) return;
        let sequence = new Sequence(), ready = false;
        let persistent = phase === "curse", asset = settings[phase]?.trim(), sound = settings[phase + "Sound"]?.trim();
        let opacity = persistent ? settings.curseOpacity : settings.opacity;
        if (asset && opacity && (!asset.startsWith("jb2a.") || Sequencer.Database.entryExists(asset))) {
            let part = sequence.effect().file(asset).opacity(opacity);
            if (persistent) {
                if (!effect.active || !effect.parent.effects.has(effect.id)) return;
                part.origin(effect.uuid).attachTo(token, {bindAlpha: true}).scaleToObject(1.65).belowTokens()
                    .fadeIn(350).fadeOut(450).persist().tieToDocuments([effect, token.document]);
            } else part.atLocation(token).scaleToObject(1.85);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (sound && settings.volume) {
            let part = sequence.sound().file(sound).volume(settings.volume);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (ready) await sequence.play();
    } catch (error) {
        console.warn("Angrboda’s Fury media unavailable", error);
    }
}

function defenses(actor, type) {
    let immune = actor.system.traits.di.value.has(type) || actor.appliedEffects.some(effect =>
        state(effect)?.type === type && state(effect).immune);
    let fields = immune ? ["di", "dr", "dv"] : ["dv"];
    let changes = fields.map(field => ({key: "system.traits." + field + ".value",
        mode: CONST.ACTIVE_EFFECT_MODES.ADD, priority: 10000, value: immune ? "-" + type : type}));
    return {immune, changes};
}

function present(effect) {
    return effect?.active && effect.parent.effects.get(effect.id) === effect;
}

function linked(effect, focus) {
    return present(focus) && effect.origin === focus.uuid && focus.flags[mod]?.furyTarget === effect.uuid;
}

async function resolve({workflow}) {
    let cast = casts.get(workflow);
    if (!cast || cast.resolved || workflow.aborted) return;
    cast.resolved = true;
    let {target, type} = cast, {item, actor, chatCard} = workflow;
    let {effectUtils, genericUtils} = chrisPremades.utils;
    let focusId = chatCard?.system?.concentration ?? chatCard?.getFlag("dnd5e", "use.concentrationId");
    let focus = focusId ? actor.effects.get(focusId) : effectUtils.getConcentrationEffect(actor, item);
    if (!present(focus)) return;
    let uuid = target.document.uuid;
    if (!target.document.parent.tokens.has(target.id) || workflow.saves.has(target) ||
        workflow.workflowOptions.mmmCarefulSpellTargets?.includes(uuid)) {
        await actor.endConcentration(focus);
        return;
    }
    if (!workflow.failedSaves.has(target) || !workflow.tokenSaves?.[uuid]) {
        ui.notifications.warn("Angrboda’s Fury needs a resolved Wisdom save. Check the target’s save on the spell card.");
        return;
    }
    let dc = Number(workflow.targetSaveDetails?.[uuid]?.rollDC ?? workflow.activity.save.dc.value);
    if (!(dc > 0 && Number.isFinite(dc))) return ui.notifications.warn("Angrboda’s Fury could not determine the spell save DC.");
    let {immune, changes} = defenses(target.actor, type);
    let duration = workflow.chatCard?.getFlag(mod, "extendedSpell")?.seconds || focus.duration.seconds ||
        (focus.duration.rounds * CONFIG.time.roundTime) || 60;
    let data = {
        name: "Angrboda’s Fury · " + label(type), img: item.img, origin: focus.uuid, transfer: false,
        duration: {seconds: duration}, changes,
        flags: {
            dnd5e: {dependentOn: focus.uuid}, dae: {stackable: "multi"},
            [cpr]: {macros: {combat: [macro], effect: [macro]}},
            [mod]: {fury: {type, immune, dc, target: uuid, focus: focus.uuid, item: item.uuid,
                blind: !!chatCard?.blind, private: !!chatCard?.whisper?.length,
                heightened: workflow.workflowOptions.mmmHeightenedSpell?.tokenUuid === uuid,
                media: media(item, type, workflow, target)}}
        }
    };
    applySpellCurse(item, data);
    let effect = await effectUtils.createEffect(target.actor, data,
        {identifier, rules: "modern", parentEntity: focus, animate: false});
    if (!effect) return ui.notifications.warn("Angrboda’s Fury could not apply its curse.");
    if (workflow.aborted || !present(focus)) {
        if (present(effect)) await genericUtils.remove(effect);
        return;
    }
    await genericUtils.setFlag(focus, mod, "furyTarget", effect.uuid);
    if (!present(effect) || !present(focus)) return;
    void play(effect, target, "impact");
    void play(effect, target, "curse");
}

async function repeat({trigger}) {
    let {entity: effect, token, previousRound, previousTurn} = trigger;
    let data = state(effect), combat = game.combat;
    if (!data || !combat || !present(effect) || token?.document.uuid !== data.target || token.actor !== effect.parent) return;
    let key = [combat.id, previousRound, previousTurn].join("/");
    if (turns.get(effect) === key) return;
    turns.set(effect, key);
    let round = combat.round, turn = combat.turn;
    let focus = await fromUuid(data.focus);
    let valid = () => present(effect) && linked(effect, focus) && game.combat === combat && combat.round === round &&
        combat.turn === turn && token.document.parent.tokens.has(token.id);
    if (!valid()) return;
    let session = promptSession(effect.parent, valid);
    let blind = data.blind || token.document.hidden || MidiQOL.configSettings().rollSavesBlind?.some(k => k === "all" || k === "wis");
    if (token.document.hidden) session.userId = game.users.activeGM?.id;
    session.rollMode = blind ? "blindroll" : data.private ? "gmroll" : "publicroll";
    let answer = await buttons(session, "Angrboda’s Fury",
        "<p>Make a <strong>Wisdom saving throw</strong> to end the curse? This costs no action.</p>",
        [["Roll Wisdom save", "save"], ["Let the curse remain", "pass"]], {reaction: banner(effect, "save")});
    if (answer !== "save" || !valid()) return;
    let rolls = await MidiQOL.socket().executeAsUser("rollAbility", session.userId, {
        saveDetails: {actorUuid: effect.parent.uuid, rollType: "save", rollAbilities: ["wis"], rollDC: data.dc,
            isMagicSave: true, saveItemUuid: data.item, disadvantage: data.heightened},
        displayOptions: {chatMessage: true, fastForward: true, rollMode: session.rollMode}
    });
    let roll = rolls?.[0];
    if (!present(effect) || !linked(effect, focus) || !Number.isFinite(roll?.total)) return;
    let success = roll.total >= data.dc;
    if (MidiQOL.checkRule("criticalSaves")) {
        if (roll.isCritical) success = true;
        if (roll.isFumble) success = false;
    }
    if (success) await focus.parent.endConcentration(focus);
}

async function release({trigger: {entity: effect}}) {
    let data = state(effect);
    if (!data || ended.has(effect)) return;
    ended.add(effect);
    let focus = await fromUuid(data.focus);
    if (linked(effect, focus)) await focus.parent.endConcentration(focus);
    if (!data.media) return;
    let token = (await fromUuid(data.target))?.object;
    if (token?.actor === effect.parent) void play(effect, token, "release");
}

registerItemMacros({
    identifier: macro, name: "Angrboda’s Fury",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: choose}, {pass: "rollFinished", priority: 50, macro: resolve}]},
    combat: [{pass: "turnEnd", priority: 50, macro: repeat}],
    effect: [{pass: "deleted", priority: 50, macro: release}]
});
