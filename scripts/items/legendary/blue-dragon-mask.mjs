import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {canSpend} from "../../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";
import {convertDistance, sceneFeet} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {registerLegendaryResistance} from "../../game-mechanics/save-reactions.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "blueDragonMask";
let sightId = "blueDragonSight1", manualId = "utilityBluDraMas";
let queues = new WeakMap(), reviews = new WeakSet(), saves = new WeakSet(), checks = new WeakSet();
let absorbing = new WeakSet(), applied = new WeakMap();
let escape = text => foundry.utils.escapeHTML(String(text));
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);

function isMask(item) {
    return item?.flags?.[mod]?.blueDragonMask && item.flags[cpr]?.info?.identifier === identifier;
}

function equipped(item) {
    return isMask(item) && item.system.equipped && item.system.attuned && item.system.quantity > 0;
}

function active(item) {
    return equipped(item) && item.actor?.items.get(item.id) === item && item.effects.some(effect => effect.transfer && effect.active);
}

function queue(doc, fn) {
    if (!queues.has(doc)) queues.set(doc, new foundry.utils.Semaphore(1));
    return queues.get(doc).add(fn);
}

function banner(item, stage) {
    return {feature: identifier, stage, img: item.img};
}

function viewers(token, card) {
    if (token?.document.hidden || card?.blind) return game.users.filter(u => u.isGM).map(u => u.id);
    if (card?.whisper?.length) return [...new Set([...card.whisper, card.author?.id ?? game.user.id])];
}

async function animate(item, key, token, users, source) {
    try {
        if (!globalThis.Sequence || !token || users?.length === 0 || !config(item, "playAnimation")) return;
        let opacity = Math.clamp(Number(config(item, "opacity")) / 100, 0, 1);
        let volume = Math.clamp(Number(config(item, "volume")) / 100, 0, 1);
        let asset = config(item, key)?.trim();
        let sound = config(item, key + "Sound")?.trim();
        let sequence = new Sequence(), play = false;
        if (asset && opacity && (!asset.startsWith("jb2a.") || Sequencer.Database.entryExists(asset))) {
            let part = sequence.effect().file(asset);
            if (source && source !== token && !source.document.hidden && source.scene === token.scene) part.atLocation(source).stretchTo(token);
            else part.atLocation(token).scaleToObject(1.8);
            part.opacity(opacity).duration(2000).fadeOut(400);
            if (users) part.forUsers(users);
            play = true;
        }
        if (sound && volume) {
            let part = sequence.sound().file(sound).volume(volume);
            if (users) part.forUsers(users);
            play = true;
        }
        if (play) await sequence.play();
    } catch (error) {
        console.warn("Blue Dragon Mask media unavailable", error);
    }
}

let recharge = {period: "recharge", type: "recoverAll", formula: "6"};

function pools(mask) {
    let list = [];
    for (let item of mask.actor.items) {
        if (item === mask) continue;
        let activities = [...(item.system.activities?.values?.() ?? [])];
        let named = entry => /breath/i.test(entry.name ?? "") || /breath/i.test(entry.system?.identifier ?? "");
        if (!named(item) && !activities.some(named)) continue;
        for (let entry of [item, ...activities]) {
            let uses = entry === item ? item.system.uses : entry.uses;
            if (!uses?.max || !uses.recovery?.some(p => ["sr", "lr"].includes(p.period))) continue;
            if (uses.recovery.some(p => p.period === "recharge" && p !== recharge)) continue;
            let key = item.id + ":" + (entry === item ? "item" : entry.id);
            let name = entry === item ? item.name : item.name + " · " + entry.name;
            list.push({key, name, uses, approved: mask.flags[mod].breaths?.[key]});
        }
    }
    return list;
}

Hooks.on("applyActiveEffect", (actor, change) => {
    if (change.key !== "system.attributes.ac.value" || change.mode !== 0) return;
    let mask = change.effect?.parent;
    if (!equipped(mask) || mask.actor !== actor || actor.items.find(active) !== mask) return;
    let {attributes, abilities, traits} = actor.system;
    let armored = actor.itemTypes.equipment.some(item => item.system.equipped && !["shield", "natural"].includes(item.system.type.value) &&
        Object.hasOwn(CONFIG.DND5E.armorTypes, item.system.type.value));
    if (!armored) attributes.ac.value += Math.max(0, abilities.cha?.mod ?? 0);
    let senses = attributes.senses;
    senses.darkvision = (senses.darkvision ?? 0) + convertDistance(60, "ft", senses.units);
    absorbing.delete(actor);
    if (traits.di.value.has("lightning")) {
        for (let key of ["di", "dr", "dv"]) traits[key].value.delete("lightning");
        traits.da ??= {};
        traits.da.lightning = Math.min(-0.5, Number(traits.da.lightning) || 0);
        absorbing.add(actor);
    } else if (traits.dr.value.has("lightning")) traits.di.value.add("lightning");
    else traits.dr.value.add("lightning");
    if (!mask.flags[mod].breaths) return;
    for (let {uses, approved} of pools(mask)) {
        if (approved && !uses.recovery.includes(recharge)) uses.recovery = [recharge, ...uses.recovery];
    }
});

async function review(mask, manual) {
    if (reviews.has(mask) || !active(mask)) return;
    let choices = pools(mask).filter(p => manual || p.approved === undefined);
    if (!choices.length) {
        if (manual) ui.notifications.info("No eligible rest-based breath weapon pools found.");
        return;
    }
    let gm = game.users.activeGM;
    if (!gm?.active) return ui.notifications.warn("Use Review Breath Weapons when a GM is online.");
    reviews.add(mask);
    try {
        for (let {key, name, uses} of choices) {
            let valid = () => active(mask) && pools(mask).some(p => p.key === key) && game.users.activeGM?.id === gm.id;
            if (!valid()) continue;
            let content = `<p>Does <strong>${escape(name)}</strong> qualify as a breath weapon for ${escape(mask.actor.name)}?</p>
                <p>A 6 restores all uses. Rest recovery stays in place. Currently spent: ${uses.spent} of ${uses.max}.</p>`;
            let answer = await buttons({userId: gm.id, actorName: mask.actor.name, valid}, "Dragon Breath", content,
                [["Allow Recharge 6", "approve"], ["Exclude this pool", "deny"]], {reaction: banner(mask, "review")});
            if (!answer) break;
            if (!valid() || !["approve", "deny"].includes(answer)) continue;
            await mask.setFlag(mod, "breaths." + key, answer === "approve");
        }
    } finally {
        reviews.delete(mask);
    }
}

async function rollBreath(mask) {
    let choices = pools(mask).filter(p => p.approved && p.uses.spent > 0);
    if (!choices.length) return ui.notifications.info("No approved breath weapon has spent uses. Use Review Breath Weapons to check eligibility.");
    let answer = await buttons(promptSession(mask.actor, () => active(mask)), "Dragon Breath",
        "<p>Choose a breath weapon. A roll of 6 restores all its spent uses.</p>",
        [...choices.map(({name}, i) => [name, "pool" + i]), ["Cancel", "cancel"]], {reaction: banner(mask, "recharge")});
    let choice = choices.find((p, i) => answer === "pool" + i);
    if (!choice || !active(mask)) return;
    let pool = pools(mask).find(p => p.key === choice.key && p.approved && p.uses.spent > 0);
    if (pool?.uses.recovery.includes(recharge)) await pool.uses.rollRecharge({apply: true});
}

function sightOf(mask) {
    return mask.actor.effects.find(effect => effect.flags?.[mod]?.blueSight === mask.id);
}

async function changed(item, userId, removed = false) {
    let actor = item.actor;
    if (!actor || userId !== game.user.id) return;
    if (isMask(item) && (removed || !active(item))) {
        let effect = sightOf(item);
        if (effect) await chrisPremades.utils.genericUtils.remove(effect);
        return;
    }
    if (removed) return;
    let mask = actor.items.find(active);
    if (mask) await review(mask, false);
}

Hooks.on("createItem", (item, options, userId) => changed(item, userId));
Hooks.on("updateItem", (item, delta, options, userId) => {
    if (delta.system?.equipped === undefined && delta.system?.attuned === undefined && !delta.system?.activities &&
        !delta.system?.uses?.recovery && !delta.effects && !delta.name && delta.system?.quantity === undefined) return;
    return changed(item, userId);
});
Hooks.on("deleteItem", (item, options, userId) => changed(item, userId, true));

async function grantSight(mask, token) {
    return queue(mask, async () => {
        let sight = mask.system.activities.get(sightId);
        if (!active(mask) || !(sight?.uses.value > 0) || sightOf(mask)) return;
        let {effectUtils, genericUtils} = chrisPremades.utils;
        let range = convertDistance(30, "ft", mask.actor.system.attributes.senses.units);
        let effect = await effectUtils.createEffect(mask.actor, {
            name: "Dragon Sight", img: mask.img, origin: mask.uuid, transfer: false, duration: {seconds: 300},
            flags: {[mod]: {blueSight: mask.id}, dae: {stackable: "noneNameOnly"}},
            changes: [
                {key: "system.attributes.senses.blindsight", mode: 4, priority: 70, value: String(range)},
                {key: "ATL.detectionModes.blindsight.range", mode: 4, priority: 70, value: String(sceneFeet(token?.scene ?? canvas.scene, 30))},
                {key: "ATL.detectionModes.blindsight.enabled", mode: 5, priority: 71, value: "true"}
            ]
        }, {identifier: "blueMaskDragonSight", animate: false});
        if (!effect) return;
        try {
            if (active(mask) && mask.system.activities.get(sightId)?.uses.value > 0) {
                await mask.update({["system.activities." + sightId + ".uses.spent"]: 1});
                if (mask.system.activities.get(sightId)?.uses.spent === 1) {
                    void animate(mask, "sight", token, viewers(token));
                    return;
                }
            }
        } finally {
            if (!active(mask) || mask.system.activities.get(sightId)?.uses.spent !== 1) await genericUtils.remove(effect);
        }
    });
}

async function commit(sender, {actorUuid, itemId, proof}) {
    let actor = await fromUuid(actorUuid);
    let item = actor?.items?.get(itemId);
    if (!active(item)) return false;
    return queue(item, async () => {
        if (!await canSpend(sender, actor, identifier, itemId, proof) || !active(item) || !(item.system.uses.value > 0)) return false;
        await item.update({"system.uses.spent": 1});
        return item.system.uses.spent === 1;
    });
}

registerRequest("blueMaskLegendary", (sender, data) => game.user.id === game.users.activeGM?.id && commit(sender, data));

async function legendary(mask, token, {valid, mode, rollerId, getSave} = {}) {
    let actor = mask.actor;
    let pending = () => active(mask) && mask.system.uses.value > 0 && (!valid || valid());
    if (!pending() || (getSave && !await getSave())) return;
    let session = promptSession(actor, pending);
    session.rollMode = mode;
    if (mode === "blindroll" || token?.document.hidden) session.userId = game.users.activeGM?.id;
    else if (mode === "selfroll" && rollerId) session.userId = rollerId;
    if (!session.userId) return;
    let spend = {action: identifier, actorUuid: actor.uuid, itemId: mask.id};
    let text = getSave ? "Turn this failed saving throw into a success?" :
        "Spend Legendary Resistance for a failed save? The GM must apply this manual success.";
    let answer = await buttons(session, "Legendary Resistance",
        `<p><strong>${escape(actor.name)}</strong> · ${text}</p><p>This use returns after a Long Rest.</p>`,
        [["Succeed instead", "succeed"], ["Decline", "decline"]], {reaction: banner(mask, "legendary"), spend});
    if (answer !== "succeed" || !pending() || (getSave && !await getSave()) || !pending()) return;
    let gm = game.users.activeGM;
    let paid = gm && gm.id !== game.user.id ? await requestUser(gm.id, "blueMaskLegendary", spend) : await commit(game.user, spend);
    if (!paid) return;
    let users = viewers(token, {blind: mode === "blindroll"});
    if (!users && mode === "selfroll") users = [rollerId ?? session.userId];
    if (!users && mode === "gmroll") users = [...new Set([...game.users.filter(u => u.isGM).map(u => u.id), rollerId ?? session.userId])];
    void animate(mask, "legendary", token, users);
    return true;
}

registerLegendaryResistance(async ({target, details, result, valid, ...context}) => {
    let mask = target.actor.items.find(active);
    if (!mask || saves.has(details)) return;
    saves.add(details);
    let roll = result[0];
    return legendary(mask, target, {...context, valid: () => valid() && target.actor === mask.actor && result[0] === roll});
});

async function use({workflow}) {
    let mask = workflow.actor.items.get(workflow.item.id);
    try {
        if (!active(mask)) ui.notifications.warn("Equip and attune to the Blue Dragon Mask first.");
        else if (workflow.activity.id === "blueBreathReview") await review(mask, true);
        else if (workflow.activity.id === "blueBreathRoll01") await rollBreath(mask);
        else if (workflow.activity.id === manualId) {
            if (mask.system.uses.value > 0) await legendary(mask, workflow.token);
            else ui.notifications.warn("Legendary Resistance returns after a Long Rest.");
        } else if (workflow.activity.id === sightId) {
            let available = () => active(mask) && mask.system.activities.get(sightId)?.uses.value > 0 && !sightOf(mask);
            if (!available()) ui.notifications.warn("Dragon Sight is already active or spent.");
            else {
                let choice = await buttons(promptSession(mask.actor, available), "Dragon Sight",
                    "<p>Gain 30 feet of Blindsight for five minutes? This use returns after a Long Rest.</p>",
                    [["Activate Blindsight", "activate"], ["Cancel", "cancel"]], {reaction: banner(mask, "sight")});
                if (choice === "activate" && available()) await grantSight(mask, workflow.token);
            }
        } else return;
    } catch (error) {
        console.error("Blue Dragon Mask", error);
        ui.notifications.warn("Check the mask and its remaining uses before trying again.");
    }
    return true;
}

async function tongue({trigger}) {
    let {actor, entity, config, options, skillId, checkId, tool} = trigger;
    let ability = config.ability ?? checkId ?? actor.system.skills?.[skillId]?.ability ?? actor.system.tools?.[tool]?.ability;
    if (ability !== "cha" || !active(entity) || checks.has(config) || options.advantage || config.advantage || config.simulate) return;
    checks.add(config);
    let targets = [...game.user.targets];
    let dragon = targets.length === 1 && targets[0].actor;
    let known = dragon && !targets[0].document.hidden && dragon.system.details?.type?.value === "dragon" &&
        (/\bblue (?:dragon|wyrmling)\b/i.test(dragon.name) || /^blue(?: dragon)?$/i.test(dragon.system.details.type.subtype ?? ""));
    let valid = () => active(entity) && !config.workflow?.aborted;
    let session = promptSession(actor, valid);
    session.rollMode = trigger.message?.rollMode;
    if (session.rollMode === "blindroll") session.userId = game.users.activeGM?.id;
    if (known || await buttons(session, "Dragon Tongue", "<p>Is this Charisma check against a blue dragon?</p>",
        [["Yes, gain advantage", "yes"], ["No", "no"]], {reaction: banner(entity, "tongue")}) === "yes") {
        if (valid()) options.advantage = true;
    }
}

Hooks.on("midi-qol.dnd5eCalculateDamage", (actor, parts) => {
    if (!absorbing.has(actor) || !actor.items.find(active)) return;
    for (let part of parts) {
        if (part.type !== "lightning" || part.value >= 0 || !(part.active?.absorption || part.active?.type?.absorption)) continue;
        part.type = "healing";
        part.mmmBlueAbsorption = true;
    }
});

function tagDamage({workflow, trigger, ditem}, incoming) {
    let mask = trigger.entity;
    if (!active(mask) || workflow.aborted || !ditem?.wasHit || !ditem.calcDamageOptions?.midi) return;
    let token = fromUuidSync(ditem.targetUuid)?.object;
    if (!token || token.actor?.uuid !== ditem.actorUuid) return;
    if (incoming) {
        if (mask.actor !== token.actor || !ditem.damageDetail.some(p => p.mmmBlueAbsorption && p.value < 0)) return;
    } else {
        if (mask.actor !== workflow.actor || !["character", "npc"].includes(token.actor.type)) return;
        let lightning = ditem.damageDetail.reduce((total, p) => p.type === "lightning" &&
            !p.active?.absorption && !p.active?.type?.absorption ? total + p.value : total, 0);
        if (lightning < 1) return;
    }
    let key = incoming ? "mmmBlueHeal" : "mmmBlueShock";
    let users = viewers(token, workflow.chatCard);
    if (workflow.token?.document.hidden) users = game.users.filter(u => u.isGM && (!users || users.includes(u.id))).map(u => u.id);
    ditem.calcDamageOptions.midi[key] = {mask: mask.uuid, target: ditem.targetUuid, source: workflow.token?.document.uuid, users};
}

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    let midi = options?.midi;
    if (!midi?.mmmBlueShock && !midi?.mmmBlueHeal) return;
    applied.delete(options);
    let hp = actor.system.attributes.hp;
    let delta = (updates["system.attributes.hp.value"] ?? hp.value) - hp.value;
    let temp = (updates["system.attributes.hp.temp"] ?? hp.temp ?? 0) - (hp.temp ?? 0);
    if (midi.mmmBlueShock && (delta < 0 || temp < 0)) applied.set(options, {tag: midi.mmmBlueShock, key: "shock"});
    else if (midi.mmmBlueHeal && delta > 0) applied.set(options, {tag: midi.mmmBlueHeal, key: "absorption"});
});

Hooks.on("dnd5e.applyDamage", async (actor, amount, options) => {
    let pending = applied.get(options);
    if (!pending) return;
    applied.delete(options);
    let {tag, key} = pending;
    let mask = fromUuidSync(tag.mask), token = fromUuidSync(tag.target)?.object;
    if (!isMask(mask) || !token || token.actor?.uuid !== actor.uuid || !actor.isOwner) return;
    let source = tag.source && fromUuidSync(tag.source)?.object;
    if (key === "shock") {
        await queue(actor, async () => {
            if (actor.effects.some(effect => effect.active && effect.flags?.[mod]?.lingeringShock)) return;
            let effect = await chrisPremades.utils.effectUtils.createEffect(actor, {
                name: "Lingering Shock", origin: mask.uuid, img: mask.img, transfer: false,
                duration: actor.inCombat ? {rounds: 1} : {seconds: 6},
                changes: [{key: "flags.midi-qol.actions.reactionsMax", mode: 5, value: "0", priority: 9999}],
                flags: {[mod]: {lingeringShock: true}, dae: {specialDuration: ["turnStart"], stackable: "noneNameOnly"}}
            }, {identifier: "blueMaskLingeringShock", animate: false});
            if (effect) void animate(mask, key, token, tag.users, source);
        });
    } else if (mask.actor?.uuid === actor.uuid) void animate(mask, key, token, tag.users);
});

registerMedkitRule(identifier, ["breaths"], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let entry of next.customConfig ?? []) next.config[entry.value] = old[entry.value] ?? next.config[entry.value] ?? entry.default;
});

let situational = [{pass: "situational", priority: 50, macro: tongue}];
registerItemMacros({
    identifier: "mmmBlueDragonMask", name: "Blue Dragon Mask",
    check: situational, skill: situational, toolCheck: situational,
    midi: {
        item: [{pass: "preItemRoll", priority: 10, macro: use}],
        actor: [
            {pass: "applyDamage", priority: 100, macro: args => tagDamage(args, false)},
            {pass: "targetApplyDamage", priority: 100, macro: args => tagDamage(args, true)}
        ]
    }
});
