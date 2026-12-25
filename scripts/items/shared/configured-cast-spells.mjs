import {stampCast} from "../../classes/sorcerer/metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {findConfiguredSpell, findConfiguredSpells} from "../../lib/utilities/compendium.mjs?mmm=4f20b322f76d35425579";
import {getInscribedSpell} from "../../lib/utilities/inscription.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "./register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareIntake, requireRecipient, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {grantConsumableAction} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {notifyUser, registerNotice} from "../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let busy = new Set();
let resumedUses = new WeakMap();
let grants = new WeakMap();
let spellDoses = new Set();

function links(item) {
    return item.flags?.[mod]?.useConfiguredSpells ? item.flags["chris-premades"]?.castActivities ?? [] : [];
}

registerNotice("missingItemSpells", (sender, message) => {
    if (sender.isGM && typeof message === "string") ui.notifications.warn(message);
});

async function bindOwnedItem({trigger}) {
    let item = trigger.entity;
    let casts = links(item).filter(({activityId}) => item.system.activities.get(activityId)?.type === "cast");
    if (!casts.length) return;
    let user = game.users.get(item._stats.lastModifiedBy) ?? game.user;
    let matches = await findConfiguredSpells(item, casts.map(link => link.name), {user, warn: message => {
        if (user.active && user !== game.user) notifyUser(user.id, "missingItemSpells", message);
        else ui.notifications.warn(message);
    }});
    for (let {name, activityId} of casts) {
        let activity = item.system.activities.get(activityId);
        let spell = matches.get(name);
        if (spell && activity?.type === "cast" && activity.spell.uuid !== spell.uuid) await chrisPremades.utils.activityUtils.correctSpellLink(activity, spell);
    }
}

export async function prepareSpellFeature({workflow}) {
    if (requireRecipient({workflow})) {
        grants.delete(workflow);
        return true;
    }
    return stageSpellFeature(workflow);
}

async function stageSpellFeature(workflow) {
    grants.delete(workflow);
    let template = workflow.item.flags[mod]?.spellFeature;
    let casts = template && links(template);
    if (!casts?.length) {
        ui.notifications.warn("Update " + workflow.item.name + " in the CPR Medkit to link its spell grant.");
        return true;
    }
    let feature = foundry.utils.deepClone(template);
    let spells = await findConfiguredSpells(workflow.item, casts.map(link => link.name));
    for (let {name, activityId} of casts) {
        if (!spells.has(name)) return true;
        feature.system.activities[activityId].spell.uuid = spells.get(name).uuid;
    }
    grants.set(workflow, feature);
}

export function takeSpellFeature(workflow) {
    let feature = grants.get(workflow);
    grants.delete(workflow);
    return feature;
}

Hooks.on("midi-qol.preItemRollV2", async ({workflow}) => {
    let routes = workflow.item.flags?.["chris-premades"]?.macros?.midi?.item;
    if (!routes?.some(name => spellDoses.has(name))) return;
    if (await prepareIntake({workflow}) || await stageSpellFeature(workflow)) return false;
});

async function grantSpellDose({workflow}) {
    let actor = takeDrinker(workflow);
    let feature = takeSpellFeature(workflow);
    if (actor && feature) await grantConsumableAction(actor, workflow.item, feature);
}

export function registerSpellDose(identifier, name) {
    spellDoses.add(identifier);
    registerItemMacros({identifier, name, midi: {item: [
        {pass: "rollFinished", priority: 50, macro: grantSpellDose}
    ]}});
}

function castSource(activity) {
    let state = activity.item.flags?.[mod];
    if (state?.scribedSpell && activity.id === "ReadScribedSpell") return {uuid: state.scribedSpell, level: state.level};
    if ((state?.inscribed || state?.inscription) && ["CastCommonSpell1", "CastRareSpell001", "ReadBoundScroll9"].includes(activity.id)) {
        return {uuid: activity.spell.uuid, level: activity.spell.level};
    }
    return links(activity.item).find(entry => entry.activityId === activity.id);
}

function resolveCastSource(item, source) {
    if (source.name) return findConfiguredSpell(item, source.name);
    return getInscribedSpell(source.uuid, source.level);
}

async function checkLinkedSpell({workflow}) {
    let copy = workflow.item;
    if (copy?.type !== "spell" || !workflow.activity.consumption.spellSlot) return;
    let activity = copy.system.linkedActivity;
    if (activity?.type !== "cast") return;
    let source = castSource(activity);
    if (!source) return;
    let uuid = activity.spell.uuid;
    let spell = await resolveCastSource(activity.item, source);
    if (!spell) return false;
    let current = copy.system.linkedActivity;
    if (current && current.spell.uuid === uuid) {
        if (uuid === spell.uuid && copy._stats.compendiumSource === uuid) return;
        if (uuid !== spell.uuid) {
            try {
                await chrisPremades.utils.activityUtils.correctSpellLink(current, spell);
            } catch {
                ui.notifications.warn("Could not update the " + spell.name + " link on " + activity.item.name + ". Check item permissions and retry.");
                return false;
            }
        }
    }
    ui.notifications.warn("The " + spell.name + " link on " + activity.item.name + " changed. Cast again from the updated spellbook entry.");
    return false;
}

export function waitForLinkedSpell(activity) {
    if (activity.cachedSpell) return true;
    return new Promise(resolve => {
        let hook = Hooks.on("createItem", spell => {
            if (spell.actor === activity.actor && spell.getFlag("dnd5e", "cachedFor") === activity.relativeUUID &&
                spell._stats.compendiumSource === activity.spell.uuid) finish(true);
        });
        let timer = setTimeout(() => finish(false), 5000);
        function finish(ready) {
            Hooks.off("createItem", hook);
            clearTimeout(timer);
            resolve(ready);
        }
    });
}

export async function useConfiguredCast(wrapped, ...args) {
    if (resumedUses.get(args[0]) === this) {
        resumedUses.delete(args[0]);
        return wrapped(...args);
    }
    args[0] = stampCast(args[0] ?? {});
    let item = this.item;
    if (!item.isOwner || !item.actor || item.pack) return wrapped(...args);
    let source = castSource(this);
    if (!source) return wrapped(...args);
    let key = this.uuid;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        if (this.cachedSpell) return await wrapped(...args);
        let uuid = this.spell.uuid;
        let spell = await resolveCastSource(item, source);
        if (!spell || item.actor.items.get(item.id) !== item) return;
        let current = item.system.activities.get(this.id);
        if (current?.type !== "cast" || current.spell.uuid !== uuid) return;
        if (current.spell.uuid !== spell.uuid) {
            await chrisPremades.utils.activityUtils.correctSpellLink(current, spell);
            current = item.system.activities.get(this.id);
            if (current?.spell.uuid !== spell.uuid) return;
            if (!await waitForLinkedSpell(current)) {
                ui.notifications.warn(spell.name + " is linked to " + item.name + ", but its actor copy is not ready. Use the item again to retry.");
                return;
            }
        }
        if (current === this) return await wrapped(...args);
        let usage = {...args[0]};
        resumedUses.set(usage, current);
        try {
            return await current.use(usage, ...args.slice(1));
        } finally { resumedUses.delete(usage); }
    } finally { busy.delete(key); }
}

registerItemMacros({identifier: "mmmConfiguredCastSpells", name: "Configured Item Spells",
    item: ["created", "itemMedkit"].map(pass => ({pass, priority: 50, macro: bindOwnedItem}))});

Hooks.once("ready", () => libWrapper.register(mod, "CONFIG.DND5E.activityTypes.cast.documentClass.prototype.use", useConfiguredCast, "MIXED"));
Hooks.on("midi-qol.preTargetingV2", checkLinkedSpell);
