import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {dice, warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {mark, remove, update} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {attachGrantedItem, checkGrantedAction, endGrantedAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let pending = new WeakMap();
let appearances = [
    ["gnomishWoman", "Elderly gnomish woman in a faded dress"],
    ["halfOrcMan", "Half-orc veteran in battle-worn hide armor"],
    ["regalElf", "Regal elf in a red-and-silver cape"],
    ["humanBoy", "Dust-covered human boy in torn overalls"],
    ["tieflingWoman", "White-haired tiefling knight in silver armor"],
    ["dwarvenSailor", "Scarred dwarven sailor with a peg leg"]
];

function recipient(workflow, settings) {
    if (workflow.activity.id === settings.self) return workflow.actor;
    let target = workflow.targets.first();
    if (workflow.activity.id !== settings.other || workflow.targets.size !== 1 || !workflow.token ||
        !target?.actor || target.actor.uuid === workflow.actor.uuid || target.document.parent !== workflow.token.document.parent) return;
    let distance = chrisPremades.utils.tokenUtils.getDistance(workflow.token, target, {wallsBlock: true, checkCover: true});
    let units = target.document.parent.grid.units?.toLowerCase().replace(/\.$/, "");
    units = {feet: "ft", foot: "ft", meters: "m", metres: "m"}[units] ?? units;
    if (distance >= 0 && (units === "ft" ? distance <= 5 : CONFIG.DND5E.movementUnits[units] &&
        dnd5e.utils.convertLength(distance, units, "ft") <= 5)) return target.actor;
}

async function prepare(workflow) {
    let settings = workflow.item.flags?.[mod]?.vanity;
    if (!settings || workflow.aborted || ![settings.self, settings.other].includes(workflow.activity.id)) return;
    let actor = recipient(workflow, settings);
    if (!actor) return warn("Choose one other willing creature within 5 feet.");
    if (actor !== workflow.actor) {
        let valid = () => !workflow.aborted && recipient(workflow, settings)?.uuid === actor.uuid;
        let answer = await buttons(promptSession(actor, valid), "Magnificent Pocket Vanity",
            "Accept the makeup and wear a random disguise for up to an hour?", [["Accept", "accept"], ["Decline", "decline"]]);
        if (answer !== "accept" || !valid()) return true;
    }
    let token = workflow.activity.id === settings.self ? workflow.token : workflow.targets.first();
    pending.set(workflow, {actor, token: token?.document});
}

async function finish(workflow) {
    let plan = pending.get(workflow);
    pending.delete(workflow);
    let item = workflow.item;
    let settings = item.flags?.[mod]?.vanity;
    if (!plan || workflow.aborted || recipient(workflow, settings)?.uuid !== plan.actor.uuid) return;
    let {actor, token} = plan;
    if (workflow.activity.id === settings.other && workflow.targets.first()?.document.uuid !== token.uuid) return;
    let [key, label] = appearances[(await dice(workflow, "1d6")) - 1];
    let tokenArt = chrisPremades.utils.itemUtils.getConfig(item, key)?.trim();
    let previous = actor.effects.filter(entry => mark(entry).kind === "vanity");
    let flags = {[mod]: {commonEffect: {kind: "vanity"}}, dae: {stackable: "multi"}};
    if (tokenArt && token?.texture?.src) {
        let current = token.texture.src;
        let prior = previous.map(entry => entry.flags[mod].vanityArt).find(art => art?.token === token.uuid && art.applied === current);
        flags[mod].vanityArt = {token: token.uuid, original: prior?.original ?? current, applied: tokenArt};
        flags[cpr] = {macros: {effect: ["mmmCommonMagnificentPocketVanityRestoreDisguiseArtwork"]}};
    }
    let parent = await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: item.name + " · " + label + " (DC 13)", img: item.img, origin: item.uuid,
        transfer: false, duration: {seconds: 3600}, flags
    }, {animate: false});
    if (!parent) return;
    try {
        await attachGrantedItem(actor, foundry.utils.deepClone(item.flags[mod].grantedAction), parent);
        if (flags[mod].vanityArt) await update(token, {"texture.src": tokenArt});
    } catch (error) {
        await remove(parent);
        throw error;
    }
    for (let entry of previous) if (actor.effects.has(entry.id)) await remove(entry);
}

async function restore(effect) {
    let art = effect.flags?.[mod]?.vanityArt;
    if (!art || effect.parent?.effects.some(entry => entry.id !== effect.id && entry.flags?.[mod]?.vanityArt?.token === art.token)) return;
    let token = await fromUuid(art.token);
    if (token?.texture.src === art.applied) await update(token, {"texture.src": art.original});
}

Hooks.on("dnd5e.activityConsumption", (activity, config, message, updates) => {
    let settings = activity.item?.flags?.[mod]?.vanity;
    if (!settings || ![settings.self, settings.other].includes(activity.id)) return;
    let item = activity.actor.items.get(activity.item.id);
    let spend = updates.item.find(row => row._id === item?.id && row["system.uses.spent"] === item.system.uses.spent + 1);
    if (!spend || !item.system.properties.has("mgc") || item.system.uses.value < 1) {
        ui.notifications.warn("Applying the makeup requires one remaining charge.");
        return false;
    }
    if (item.system.quantity > 1) {
        let reserve = item.toObject();
        reserve._id = foundry.utils.randomID();
        reserve.system.quantity--;
        reserve.system.uses.spent = 0;
        reserve.system.equipped = false;
        updates.create.push(reserve);
        spend["system.quantity"] = 1;
    }
    if (spend["system.uses.spent"] === 3) spend["system.properties"] = [...item.system.properties].filter(p => p !== "mgc");
});

Hooks.on("preUpdateItem", (item, changes, options) => {
    if (!item.actor || options?.diff !== false || options.recursive !== false || !changes.flags?.[mod]?.vanity ||
        item.flags?.[cpr]?.info?.identifier !== "magnificentPocketVanity" || !changes.system) return;
    changes.system.equipped = item.system.equipped;
    if (item.system.uses.spent >= 3 && changes.system.properties)
        changes.system.properties = [...changes.system.properties].filter(p => p !== "mgc");
    let config = changes.flags[cpr]?.config;
    if (!config) return;
    for (let [key] of appearances) {
        let prior = item.flags[cpr].config?.[key];
        if (prior !== undefined) config[key] = prior;
    }
});

async function onApplyToYourself({workflow}) {
    return await prepare(workflow);
}

async function onApplyToYourselfEvent({workflow}) {
    return await finish(workflow);
}

registerItemMacros({
    identifier: "mmmCommonMagnificentPocketVanity",
    name: "Magnificent Pocket Vanity",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onApplyToYourself, activities: ["mmmApplyToYourself", "mmmApplyToOther"]},
            {pass: "rollFinished", priority: 50, macro: onApplyToYourselfEvent, activities: ["mmmApplyToYourself", "mmmApplyToOther"]}
        ]
    }
});

async function onRestoreDisguiseArtwork({trigger}) {
    await restore(trigger.entity);
}

registerItemMacros({
    identifier: "mmmCommonMagnificentPocketVanityRestoreDisguiseArtwork",
    name: "Restore disguise artwork",
    effect: [
        {
            pass: "deleted",
            priority: 50,
            macro: onRestoreDisguiseArtwork
        }
    ]
});

registerItemMacros({
    identifier: "mmmVanityDismiss",
    name: "Magnificent Pocket Vanity",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "rollFinished", priority: 50, macro: endGrantedAction}
    ]}
});
