import {itemUse, selectDocument, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {update} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function extendedPreparationReadyGunk(w, p) {
    let eligible = w.actor.items.filter(gear => !gear.system.equipped &&
        (gear.type === "weapon" || (gear.type === "equipment" && gear.system.type.value === "shield")));
    if (!eligible.length) return warn("There are no unequipped weapons or shields on your sheet.");
    p.gear = await selectDocument(w.actor, p.item, "Choose an unequipped weapon or shield within 30 feet.", eligible);
    if (!p.gear || w.actor.items.get(p.gear.id) !== p.gear || p.gear.system.equipped) return true;
}

async function extendedBenefitsReadyGunk(w, p) {
    if (w.actor.items.get(p.gear.id) === p.gear && !p.gear.system.equipped) await update(p.gear, {"system.equipped": true});
}

registerItemMacros({
    identifier: "mmmUncommonReadyGunk",
    name: "Ready Gunk",
    midi: {
        item: itemUse({preItemRoll: extendedPreparationReadyGunk, rollFinished: extendedBenefitsReadyGunk})
    }
});

let readyPack = "motos-meticulous-machinations.machinations-items";
let readyId = "qLdm80Sgg2QpGvvl";
function isReadyGunk(item) {
    return item?.flags?.["chris-premades"]?.info?.identifier === "readyGunk" ||
        (["equipment","consumable"].includes(item?.type) && ["Ready Gunk","Ready Gunk (Legacy)"].includes(item.name));
}

Hooks.once("ready", () => {
    let path = "chrisPremades.utils.compendiumUtils.";
    libWrapper.register("motos-meticulous-machinations",path+"getAllAutomations",async function(wrapped,item,options = {}) {
        let entries = await wrapped(item,options);
        if (!isReadyGunk(item) || (item.actor && !["character","npc"].includes(item.actor.type))) return entries;
        let {genericUtils} = chrisPremades.utils;
        let priority = genericUtils.getCPRSetting("additionalCompendiums")?.[readyPack];
        if (priority == null) return entries;
        let matching = entries.filter(row => !(row.source === readyPack && row.document.id === readyId));
        if (options.rules && options.rules !== genericUtils.getRules(item)) return matching;
        let doc = await game.packs.get(readyPack)?.getDocument(readyId);
        if (doc) matching.push({document:doc,source:readyPack,priority,version:doc.flags["chris-premades"].info.version});
        return matching.sort((a,b)=>a.priority-b.priority);
    },"WRAPPER");
    libWrapper.register("motos-meticulous-machinations",path+"getPreferredAutomation",async function(wrapped,item,options) {
        if (!isReadyGunk(item)) return wrapped(item,options);
        return (await chrisPremades.utils.compendiumUtils.getAllAutomations(item,options))[0]?.document;
    },"MIXED");
});
Hooks.on("preUpdateItem",(item,delta,options) => {
    if (!item.actor || options?.diff !== false || options.recursive !== false || delta.flags?.["chris-premades"]?.info?.identifier !== "readyGunk") return;
    if (delta.system?.source) delta.system.source.rules = item.system.source.rules;
    delta.flags["chris-premades"].info.rules = "";
});
