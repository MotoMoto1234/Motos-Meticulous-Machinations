import {applySpellCurse} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient} from "../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {afterDeferredDamage} from "../classes/sorcerer/empowered-spell.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "rayOfEnfeeblement";
let macro = "mmmRayOfEnfeeblement", casts = new WeakMap(), turns = new WeakMap(), ended = new WeakSet();
let reducing = new WeakSet();
let state = effect => effect?.flags?.[mod]?.[identifier];
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let present = effect => effect?.active && effect.parent.effects.get(effect.id) === effect;
let draining = effect => state(effect)?.brief === false && present(effect);
let gmIds = () => game.users.filter(user => user.isGM).map(user => user.id);

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

function settings(item, card, source, target) {
    if (!config(item, "playAnimation")) return;
    let ratio = key => Math.clamp(Number(config(item, key)) / 100, 0, 1);
    let users = card?.blind || source?.document.hidden || target.document.hidden ? gmIds() :
        card?.whisper?.length ? [...new Set([...card.whisper, game.user.id])] : null;
    let media = {users, volume: ratio("volume"), opacity: ratio("opacity"), auraOpacity: ratio("auraOpacity")};
    for (let phase of ["beam", "aura", "drain", "release"]) {
        media[phase] = config(item, phase + "File")?.trim();
        if (phase !== "aura") media[phase + "Sound"] = config(item, phase + "Sound")?.trim();
    }
    return media;
}

async function play(media, phase, token, effect, source) {
    if (!media || !token || !globalThis.Sequence) return;
    try {
        let users = token.document.hidden ? gmIds() : media.users;
        if (users?.length === 0) return;
        let aura = phase === "aura", file = media[phase], sound = media[phase + "Sound"];
        let opacity = aura ? media.auraOpacity : media.opacity;
        let sequence = new Sequence(), ready = false;
        if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
            let part = sequence.effect().file(file).opacity(opacity);
            if (aura) {
                if (!present(effect)) return;
                part.origin(effect.uuid).attachTo(token, {bindAlpha: true}).scaleToObject(1.65)
                    .belowTokens().fadeIn(350).fadeOut(400).persist().tieToDocuments([effect, token.document]);
            } else if (phase === "beam" && source && source !== token) {
                part.atLocation(source).stretchTo(token).tint(0x0e1906);
                if (users) part.forUsers(users);
                part = sequence.effect().file(file).atLocation(source).stretchTo(token).opacity(opacity).delay(95);
            } else part.atLocation(token).scaleToObject(1.7).tint(0xc2ff64);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (sound && media.volume) {
            let part = sequence.sound().file(sound).volume(media.volume);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (ready) await sequence.play();
    } catch (error) {
        console.warn("Ray of Enfeeblement media unavailable", error);
    }
}

function validate({workflow}) {
    if (workflow.activity.id !== "saveRayOfEnfeIII" || casts.has(workflow)) return;
    if (requireRecipient({workflow})) return true;
    let target = workflow.targets.first();
    if (!target.actor.system.isCreature || !target.document.parent.tokens.has(target.id) ||
        (workflow.token && MidiQOL.checkActivityRange(workflow.activity, workflow.token, workflow.targets, false).result === "fail")) {
        ui.notifications.warn("Choose a creature within range of Ray of Enfeeblement.");
        return true;
    }
    workflow.workflowOptions.ignoreUserTargets = true;
    casts.set(workflow, {target});
}

function linked(effect, focus) {
    return present(focus) && effect.origin === focus.uuid && focus.flags[mod]?.rayTarget === effect.uuid;
}

async function resolve({workflow}) {
    let cast = casts.get(workflow);
    if (!cast || cast.resolved || workflow.aborted) return;
    cast.resolved = true;
    let {target} = cast, {actor, item, chatCard, token} = workflow;
    let {genericUtils, effectUtils} = chrisPremades.utils;
    let id = chatCard?.getFlag("dnd5e", "use.concentrationId");
    let focus = id ? actor.effects.get(id) : effectUtils.getConcentrationEffect(actor, item);
    if (!present(focus)) return;
    let uuid = target.document.uuid;
    if (!target.document.parent.tokens.has(target.id) || workflow.workflowOptions.mmmCarefulSpellTargets?.includes(uuid)) {
        await actor.endConcentration(focus);
        return;
    }
    let brief = workflow.saves.has(target);
    if (!brief && (!workflow.failedSaves.has(target) || !workflow.tokenSaves?.[uuid])) {
        ui.notifications.warn("Ray of Enfeeblement needs a resolved Constitution save. Check the spell card.");
        return;
    }
    let dc = Number(workflow.targetSaveDetails?.[uuid]?.rollDC ?? workflow.activity.save.dc.value);
    let template = item.effects.get(brief ? "dFDS2aa0ugVsEmrs" : "vM5VsxL3ZN4lh9AQ");
    if (!template || (!brief && !(Number.isFinite(dc) && dc > 0))) {
        ui.notifications.warn("Check the Ray of Enfeeblement Medkit and spell save DC.");
        return;
    }
    let data = template.toObject();
    delete data._id;
    delete data._stats;
    data.origin = focus.uuid;
    data.flags.dnd5e = {dependentOn: focus.uuid};
    let combat = game.combat;
    if (brief && combat?.started && combat.turns.some(turn => turn.token?.uuid === token?.document.uuid)) {
        data.duration = {combat: combat.id, startRound: combat.round, startTurn: combat.turn};
    } else if (!brief) {
        data.duration = {seconds: chatCard?.getFlag(mod, "extendedSpell")?.seconds || focus.duration.seconds ||
            focus.duration.rounds * CONFIG.time.roundTime || 60};
    }
    let media = settings(item, chatCard, token, target);
    data.flags[mod] = {[identifier]: {brief, dc, item: item.uuid, focus: focus.uuid, target: uuid,
        heightened: workflow.workflowOptions.mmmHeightenedSpell?.tokenUuid === uuid,
        blind: !!chatCard?.blind, private: !!chatCard?.whisper?.length, media}};
    void play(media, "beam", target, null, token);
    if (!brief) applySpellCurse(item, data);
    let effect = await effectUtils.createEffect(target.actor, data, {
        parentEntity: focus, identifier: brief ? "brieflyEnfeebled" : "rayEnfeebled", rules: "modern", animate: false
    });
    if (!effect) return ui.notifications.warn("Ray of Enfeeblement could not apply its effect.");
    if (workflow.aborted || !present(focus)) {
        if (present(effect)) await genericUtils.remove(effect);
        return;
    }
    let changes = {["flags." + mod + ".rayTarget"]: effect.uuid};
    if (brief && data.duration.combat) {
        changes["flags." + mod + ".rayCaster"] = token.document.uuid;
        changes["flags." + cpr + ".macros.combat"] = [...new Set([...(focus.flags[cpr]?.macros?.combat ?? []), macro])];
    }
    await genericUtils.update(focus, changes);
    if (!present(effect) && linked(effect, focus)) await actor.endConcentration(focus);
    if (present(effect) && linked(effect, focus)) void play(media, "aura", target, effect);
}

async function expireBrief({trigger: {entity: focus, token}}) {
    if (present(focus) && focus.flags[mod]?.rayCaster && focus.flags[mod].rayCaster === token?.document.uuid)
        await focus.parent.endConcentration(focus);
}

async function repeat({trigger}) {
    let {entity: effect, token, previousRound, previousTurn} = trigger;
    let data = state(effect), combat = game.combat;
    if (!draining(effect) || !combat || token?.document.uuid !== data.target || token.actor !== effect.parent) return;
    let key = [combat.id, previousRound, previousTurn].join("/");
    if (turns.get(effect) === key) return;
    turns.set(effect, key);
    let round = combat.round, turn = combat.turn;
    let focus = await fromUuid(data.focus);
    let valid = () => draining(effect) && linked(effect, focus) && game.combat === combat && combat.round === round &&
        combat.turn === turn && token.document.parent.tokens.has(token.id);
    if (!valid()) return;
    let session = promptSession(effect.parent, valid);
    let blind = data.blind || token.document.hidden || MidiQOL.configSettings().rollSavesBlind?.some(k => k === "all" || k === "con");
    if (token.document.hidden) session.userId = game.users.activeGM?.id;
    session.rollMode = blind ? "blindroll" : data.private ? "gmroll" : "publicroll";
    let answer = await buttons(session, "Ray of Enfeeblement",
        "<p>Make a <strong>Constitution saving throw</strong> to end the ray. Until you succeed, you have disadvantage on Strength tests and subtract <strong>1d8</strong> from damage rolls.</p>",
        [["Roll Constitution save", "save"], ["Resolve manually", "manual"]],
        {reaction: {feature: identifier, stage: "save", img: effect.img}});
    if (answer !== "save" || !valid()) return;
    let rolls = await MidiQOL.socket().executeAsUser("rollAbility", session.userId, {
        saveDetails: {actorUuid: effect.parent.uuid, rollType: "save", rollAbilities: ["con"], rollDC: data.dc,
            isMagicSave: true, saveItemUuid: data.item, disadvantage: data.heightened},
        displayOptions: {chatMessage: true, fastForward: true, rollMode: session.rollMode}
    });
    let roll = rolls?.[0];
    if (!valid() || !Number.isFinite(roll?.total)) return;
    let success = roll.total >= data.dc;
    if (MidiQOL.checkRule("criticalSaves")) {
        if (roll.isCritical) success = true;
        if (roll.isFumble) success = false;
    }
    if (success) await focus.parent.endConcentration(focus);
    else void play(data.media, "drain", token);
}

async function release({trigger: {entity: effect}}) {
    let data = state(effect);
    if (!data || ended.has(effect)) return;
    ended.add(effect);
    let focus = await fromUuid(data.focus);
    if (linked(effect, focus)) await focus.parent.endConcentration(focus);
    let token = (await fromUuid(data.target))?.object;
    if (token?.actor === effect.parent) void play(data.media, "release", token);
}

function damageParts(roll, fallback) {
    if (!(roll.total > 0)) return [];
    let parts = game.system.dice.aggregateDamageRolls([roll], {respectProperties: true});
    return parts.map(part => ({type: part.options.type || roll.options.type || fallback, amount: part.total}))
        .filter(part => part.amount > 0 && Number.isFinite(part.amount) &&
            !["healing", "temphp", "vitality", "maximum", "midi-none", "none"].includes(part.type) &&
            !Object.hasOwn(CONFIG.DND5E.healingTypes, part.type));
}

async function penalize(groups, fallback, valid) {
    let rolls = groups.flatMap(group => group.rolls);
    if (!rolls.length || rolls.some(roll => roll.options[identifier]) || !valid()) return;
    let parts = rolls.map(roll => damageParts(roll, fallback));
    if (!parts.some(list => list.length)) return;
    let die = await chrisPremades.utils.rollUtils.rollDice("1d8");
    let remaining = die.total, index = 0;
    let {OperatorTerm, NumericTerm} = foundry.dice.terms;
    for (let group of groups) {
        let revised = [...group.rolls];
        for (let [i, roll] of group.rolls.entries()) {
            let terms = [...roll.terms];
            let available = roll.total;
            for (let {type, amount} of parts[index++]) {
                if (!remaining || available <= 0) break;
                let penalty = Math.min(remaining, amount, available);
                let flavor = type === (roll.options.type || fallback) ? "Ray of Enfeeblement · d8 rolled " + die.total : type;
                let term;
                if (penalty === die.total) {
                    term = die.terms[0];
                    term.options.flavor = flavor;
                } else {
                    term = await new NumericTerm({number: penalty, options: {flavor}}).evaluate();
                }
                terms.push(new OperatorTerm({operator: "-"}), term);
                remaining -= penalty;
                available -= penalty;
            }
            if (terms.length === roll.terms.length) continue;
            let options = {...roll.options, [identifier]: die.total};
            let updated = roll.constructor.fromTerms(terms, options);
            updated.data = roll.data;
            revised[i] = updated;
            group.revised = revised;
        }
    }
    if (!valid()) return;
    for (let group of groups) if (group.revised) await group.apply(group.revised);
}

async function reduceDamage(workflow, other) {
    let valid = () => !workflow.aborted && workflow.actor?.appliedEffects?.some(draining);
    if (!valid() || reducing.has(workflow)) return;
    reducing.add(workflow);
    try {
        let fields = other ? [["otherDamageRolls", "setOtherDamageRolls"]] :
            [["damageRolls", "setDamageRolls"], ["bonusDamageRolls", "setBonusDamageRolls"]];
        let groups = fields.map(([field, setter]) => ({field, rolls: workflow[field] ?? [],
            apply: rolls => workflow[setter](rolls)}));
        let fallback = workflow.activity.damage?.parts?.[0]?.types?.first() ||
            (workflow.activity.type === "heal" ? "healing" : workflow.defaultDamageType);
        await penalize(groups, fallback, () => valid() && groups.every(g => !g.rolls.length || workflow[g.field] === g.rolls));
    } finally {
        reducing.delete(workflow);
    }
}

function prepareDamage({workflow}) {
    afterDeferredDamage(workflow, current => reduceDamage(current, true));
}

async function damage({workflow}) {
    await reduceDamage(workflow, false);
    await reduceDamage(workflow, true);
}

Hooks.once("ready", () => {
    libWrapper.register(mod, "CONFIG.Dice.DamageRoll.buildPost", async function (wrapped, rolls, options, message) {
        if (rolls?.length && options.evaluate !== false && !options.workflow && message.create !== false &&
            message.data?.flags?.dnd5e?.roll?.type === "damage") {
            let actor = options.subject?.actor ?? (message.data.speaker && ChatMessage.implementation.getSpeakerActor(message.data.speaker));
            if (actor?.appliedEffects?.some(draining)) {
                await penalize([{rolls, apply: revised => rolls.splice(0, rolls.length, ...revised)}],
                    undefined, () => actor.appliedEffects.some(draining));
            }
        }
        return wrapped(rolls, options, message);
    }, "WRAPPER");
});

registerItemMacros({
    identifier: macro, name: "Ray of Enfeeblement",
    midi: {
        item: [{pass: "preItemRoll", priority: 50, macro: validate}, {pass: "rollFinished", priority: 50, macro: resolve}],
        actor: [{pass: "preItemRoll", priority: 50, macro: prepareDamage}, {pass: "damageRollComplete", priority: 1000, macro: damage}]
    },
    combat: [{pass: "turnEnd", priority: 50, macro: repeat}, {pass: "turnStart", priority: 50, macro: expireBrief}],
    effect: [{pass: "deleted", priority: 50, macro: release}]
});
