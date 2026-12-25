import {applySpellCurse} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient} from "../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "contagion";
let abilities = ["str", "dex", "con", "int", "wis", "cha"];
let casts = new WeakMap(), queues = new WeakMap(), curing = new WeakSet(), ending = new WeakSet();
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let abilityName = key => game.i18n.localize(CONFIG.DND5E.abilities[key].label);
let state = effect => effect?.flags?.[mod]?.contagion;
let immune = actor => chrisPremades.utils.actorUtils.checkTrait(actor, "ci", "poisoned");
let present = effect => effect?.parent?.documentName === "Actor" && effect.parent.effects.get(effect.id) === effect;
let infected = effect => state(effect) && present(effect) && effect.active && effect.statuses.has("poisoned");

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

async function choose({workflow}) {
    if (workflow.activity.id !== "ddbContagionSave" || casts.has(workflow)) return;
    if (requireRecipient({workflow})) return true;
    let target = workflow.targets.first();
    let valid = () => !workflow.aborted && workflow.targets.size === 1 && workflow.targets.has(target) &&
        target.actor?.system.isCreature && target.document.parent.tokens.has(target.id) &&
        (!workflow.token || MidiQOL.checkActivityRange(workflow.activity, workflow.token, workflow.targets, false).result !== "fail");
    if (!valid()) {
        ui.notifications.warn("Choose one creature within reach of Contagion.");
        return true;
    }
    let options = abilities.map(key => [abilityName(key), key, {image: CONFIG.DND5E.abilities[key].icon}]);
    let ability = await buttons(promptSession(workflow.actor, valid), workflow.item.name,
        "<p>While Poisoned, the creature has disadvantage on saves using this ability. <strong>Constitution</strong> also weakens its later saves against Contagion.</p>",
        [...options, ["Cancel casting", "cancel"]], {reaction: {feature: identifier, stage: "choose", img: workflow.item.img}});
    if (!valid() || !abilities.includes(ability)) return true;
    casts.set(workflow, {ability, target, start: game.time.worldTime});
}

function settings(item) {
    if (!config(item, "playAnimation")) return;
    let percent = key => Math.clamp(Number(config(item, key)) / 100, 0, 1);
    let result = {volume: percent("volume"), opacity: percent("opacity"), auraOpacity: percent("auraOpacity")};
    for (let phase of ["impact", "aura", "established", "recovery"]) {
        result[phase] = {file: config(item, phase + "File")?.trim(), sound: config(item, phase + "Sound")?.trim()};
    }
    return result;
}

function audience(data, token) {
    if (data.blind || token?.document.hidden) return game.users.filter(user => user.isGM).map(user => user.id);
    return data.users;
}

async function animate(data, token, phase, effect) {
    try {
        let media = data.media;
        if (!media || !token || !globalThis.Sequence) return;
        let users = audience(data, token);
        if (users?.length === 0) return;
        let {file, sound} = media[phase];
        let aura = phase === "aura", opacity = aura ? media.auraOpacity : media.opacity;
        let sequence = new Sequence(), play = false;
        if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
            let part = sequence.effect().file(file).opacity(opacity);
            if (aura) {
                if (!infected(effect)) return;
                part.origin(effect.uuid).attachTo(token, {bindAlpha: true}).scaleToObject(1.55).belowTokens()
                    .fadeIn(450).fadeOut(450).persist().tieToDocuments([effect, token.document]);
            } else part.atLocation(token).scaleToObject(1.85);
            if (users) part.forUsers(users);
            play = true;
        }
        if (sound && media.volume) {
            let part = sequence.sound().file(sound).volume(media.volume);
            if (users) part.forUsers(users);
            play = true;
        }
        if (play) await sequence.play();
    } catch (error) {
        console.warn("Contagion media unavailable", error);
    }
}

async function report(actor, token, data, outcome) {
    let track = (label, count) => `<div class="mmm-disease-track"><span>${label} · ${count}/3</span><b>${"●".repeat(count)}${"○".repeat(3 - count)}</b></div>`;
    let ability = foundry.utils.escapeHTML(abilityName(data.ability));
    let content = `<section class="mmm-contagion-card"><header>Contagion · ${ability}</header><p>${outcome}</p>
        ${track("Successes", data.successes)}${track("Failures", data.failures)}</section>`;
    let whisper = audience(data, token);
    if (whisper?.length === 0) return;
    await ChatMessage.create({speaker: ChatMessage.implementation.getSpeaker({actor, token: token?.document}), content, whisper: whisper ?? []});
}

async function resolve({workflow}) {
    let cast = casts.get(workflow);
    if (!cast || cast.resolved || workflow.aborted) return;
    cast.resolved = true;
    let {target, ability, start} = cast;
    let {item, chatCard} = workflow, actor = target.actor, uuid = target.document.uuid;
    if (!target.document.parent.tokens.has(target.id) || workflow.saves.has(target) || !workflow.failedSaves.has(target) ||
        !workflow.tokenSaves?.[uuid] || workflow.workflowOptions.mmmCarefulSpellTargets?.includes(uuid)) return;
    let dc = Number(workflow.targetSaveDetails?.[uuid]?.rollDC ?? workflow.activity.save.dc.value);
    let blind = MidiQOL.configSettings().rollSavesBlind ?? [];
    let data = {ability, dc, successes: 0, failures: 0, item: item.uuid, target: uuid,
        heightened: workflow.workflowOptions.mmmHeightenedSpell?.tokenUuid === uuid,
        blind: !!(target.document.hidden || workflow.token?.document.hidden || chatCard?.blind || blind.includes("all") || blind.includes("con")),
        users: chatCard?.whisper?.length ? [...new Set([...chatCard.whisper, game.user.id])] : undefined, media: settings(item)};
    void animate(data, target, "impact");
    if (immune(actor)) return;
    let template = item.effects.get("d8lCD40KL8fdW7MB");
    if (!template || !Number.isFinite(dc) || dc <= 0) return ui.notifications.warn("Check Contagion’s effect and spell save DC.");
    if (actor.effects.some(infected)) {
        ui.notifications.info("Contagion is already active. Its progress and duration are unchanged.");
        return;
    }
    let effectData = template.toObject();
    delete effectData._id;
    delete effectData._stats;
    effectData.name = "Contagion · " + abilityName(ability);
    effectData.origin = item.uuid;
    effectData.duration.startTime = start;
    effectData.flags[mod] = {contagion: data};
    effectData.changes = [{key: "flags.midi-qol.disadvantage.save." + ability, mode: CONST.ACTIVE_EFFECT_MODES.CUSTOM,
        value: `hasCondition(${JSON.stringify(actor.uuid)}, "poisoned")`, priority: 20}];
    applySpellCurse(item, effectData);
    let effect = await chrisPremades.utils.effectUtils.createEffect(actor, effectData,
        {identifier: "contagionDisease", rules: "modern", animate: false});
    if (!effect) return ui.notifications.warn("Contagion could not apply the disease.");
    void animate(data, target, "aura", effect);
    await report(actor, target, data, "Poisoned. Make a Constitution save at the end of each turn.");
}

function enqueue(effect, task) {
    if (!queues.has(effect)) queues.set(effect, new foundry.utils.Semaphore(1));
    return queues.get(effect).add(task);
}

async function save(effect, token) {
    let actor = effect.parent, data = state(effect);
    let user = token?.document.hidden ? game.users.activeGM : chrisPremades.utils.socketUtils.firstOwner(actor);
    if (!user?.active) user = game.users.activeGM;
    if (!user?.active) return;
    let blind = data.blind || token?.document.hidden;
    let rolls = await MidiQOL.socket().executeAsUser("rollAbility", user.id, {
        saveDetails: {actorUuid: actor.uuid, rollType: "save", rollAbilities: ["con"], rollDC: data.dc,
            isMagicSave: true, saveItemUuid: data.item, disadvantage: data.heightened},
        displayOptions: {chatMessage: true, fastForward: true, rollMode: blind ? "blindroll" : data.users ? "gmroll" : "publicroll"}
    });
    let roll = rolls?.[0];
    if (!Number.isFinite(roll?.total)) return;
    if (MidiQOL.checkRule("criticalSaves")) {
        if (roll.isCritical) return true;
        if (roll.isFumble) return false;
    }
    return roll.total >= data.dc;
}

async function end(effect, token, data, outcome) {
    let actor = effect.parent;
    ending.add(effect);
    try {
        await effect.delete({mmmEndContagion: true});
    } finally {
        ending.delete(effect);
    }
    if (present(effect)) return;
    void animate(data, token, "recovery");
    await report(actor, token, data, outcome);
}

async function repeat({trigger: {entity: effect, token, previousRound, previousTurn}}) {
    if (!infected(effect) || token?.actor !== effect.parent || !game.combat) return;
    let turn = [game.combat.id, previousRound, previousTurn].join("/");
    await enqueue(effect, async () => {
        let data = state(effect);
        if (!infected(effect) || data.failures >= 3 || data.turn === turn) return;
        let success = await save(effect, token);
        if (success === undefined || !infected(effect) || state(effect).turn === turn) return;
        let next = {...data, turn};
        next[success ? "successes" : "failures"]++;
        if (next.successes === 3) return end(effect, token, next, "Third success. The disease ends.");
        let established = next.failures === 3;
        let changes = {["flags." + mod + ".contagion"]: next};
        if (established) changes.name = effect.name + " · Established";
        await effect.update(changes);
        if (!infected(effect)) return;
        if (established) void animate(next, token, "established");
        await report(effect.parent, token, next, established ? "Third failure. The disease persists for the rest of its original seven days." :
            success ? "Constitution save succeeded." : "Constitution save failed.");
    });
}

async function cure(sender, {uuid}) {
    if ((game.users.activeGM && game.users.activeGM.id !== game.user.id) || typeof uuid !== "string") return;
    let effect = await fromUuid(uuid);
    if (!infected(effect) || !ownsActor(sender, effect.parent) || curing.has(effect)) return;
    curing.add(effect);
    try {
        await enqueue(effect, async () => {
            if (!infected(effect)) return;
            let data = state(effect);
            let token = (await fromUuid(data.target))?.object;
            if (!token || token.actor !== effect.parent) token = chrisPremades.utils.actorUtils.getFirstToken(effect.parent);
            let success = await save(effect, token);
            if (success === undefined || !infected(effect)) return;
            if (success) await end(effect, token, data, "Cure succeeded. The disease ends.");
            else await report(effect.parent, token, data, "Cure resisted. Disease progress is unchanged.");
        });
    } finally {
        curing.delete(effect);
    }
}

registerRequest("cureContagion", cure);

function intercept(effect, options, userId) {
    if (options.mmmRemoveCurse && effect.flags?.[mod]?.spellCurse === identifier) return;
    if (userId !== game.user.id || options.isUndo || options["expiry-reason"] === "times-up:expired" ||
        (options.mmmEndContagion && (game.user.isGM || ending.has(effect)))) return;
    let actor = effect.parent;
    if (actor?.documentName !== "Actor" || !effect.active || !effect.statuses.has("poisoned")) return;
    let disease = infected(effect) ? effect : effect.flags.dae?.autoCreated && !immune(actor) ? actor.effects.find(infected) : undefined;
    if (!disease) return;
    let gm = game.users.activeGM, payload = {uuid: disease.uuid};
    let pending = gm && gm.id !== game.user.id ? requestUser(gm.id, "cureContagion", payload) : cure(game.user, payload);
    pending.catch(error => {
        console.warn("Contagion cure unavailable", error);
        ui.notifications.warn("Contagion remains active. The cure save could not be resolved.");
    });
    return false;
}

Hooks.on("preDeleteActiveEffect", intercept);
Hooks.on("preUpdateActiveEffect", (effect, changes, options, userId) => {
    if (changes.flags?.[mod]?.suppressedConditions?.poisoned) return;
    if (changes.disabled === true || changes.statuses && !new Set(changes.statuses).has("poisoned")) {
        return intercept(effect, options, userId);
    }
});

Hooks.on("dnd5e.getActiveEffectContextOptions", (effect, entries) => {
    if (!game.user.isGM || !state(effect) || !present(effect)) return;
    entries.push({name: "End Contagion without a save (GM)", icon: `<i class="fa-solid fa-hand-sparkles"></i>`,
        callback: () => {
            if (game.user.isGM && present(effect)) return effect.delete({mmmEndContagion: true});
        }});
});

registerItemMacros({
    identifier: "mmmContagion", name: "Contagion",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: choose}, {pass: "rollFinished", priority: 50, macro: resolve}]},
    combat: [{pass: "turnEnd", priority: 50, macro: repeat}]
});
