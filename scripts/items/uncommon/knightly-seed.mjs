import {registerMedkitRule, keepSummonProfiles} from "../../lib/utilities/medkit.mjs?mmm=809d70322e7e450942f5";
import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {linkedSummons, openSummon} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";
import {findConfiguredMonster} from "../../lib/utilities/compendium.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

import {pick} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";

async function bindKnights(workflow, item) {
    if (item.getFlag("motos-meticulous-machinations", "boundUncommon")) return warn("The seed already has a result.");
    let result = item.getFlag("motos-meticulous-machinations", "knightResult");
    if (result == null) {
        let skill = await pick(workflow, "Choose the check.", [["Strength (Athletics)", "ath"], ["Dexterity (Acrobatics)", "acr"]]);
        if (!skill) return true;
        let [roll] = await workflow.actor.rollSkill({skill, ability: skill === "ath" ? "str" : "dex"}) ?? [];
        if (!roll || workflow.aborted) return true;
        result = roll.total;
        await item.setFlag("motos-meticulous-machinations", "knightResult", result);
    }
    let table = result <= 10 ? [["Knight","mmKnight00000000"],["Warhorse","mmWarhorse000000"]] :
        result <= 15 ? [["Green Knight of the Woods"],["Warhorse","mmWarhorse000000"]] :
        result <= 19 ? [["Wyvern Knight"],["War Wyvern"]] : [["Infernal Knight"],["Nightmare","mmNightmare00000"]];
    let creatures = [];
    for (let [name, id] of table) {
        let actor = await findConfiguredMonster(item, name, id && "Compendium.dnd5e.actors24.Actor." + id, false);
        if (actor) creatures.push(actor);
    }
    if (creatures.length !== table.length) {
        if (result <= 10) return warn("Knight and Warhorse are required. The seed keeps the rolled result.");
        let [name,id] = result <= 15 ? ["Wyvern","mmWyvern00000000"] : result <= 19 ? ["Shield Guardian","mmShieldGuardian"] : ["Planetar","mmPlanetar000000"];
        let substitute = await findConfiguredMonster(item, name, "Compendium.dnd5e.actors24.Actor." + id);
        if (!substitute) return true;
        creatures = [substitute];
    }
    let activity = item.system.activities.find(a => a.type === "summon");
    await item.update({["system.activities." + activity.id + ".profiles"]: creatures.map(actor => ({
        _id: foundry.utils.randomID(), name: actor.name, uuid: actor.uuid, count: "1"
    })), "flags.motos-meticulous-machinations.boundUncommon": true, "system.uses.max": String(creatures.length)});
    return true;
}

async function prepareSummon({workflow}) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    if (workflow.activity.name === "Crack Seed and Roll") return bindKnights(workflow, item);
    if (!item.getFlag("motos-meticulous-machinations", "boundUncommon")) return warn("Crack the seed and roll first.");
    if (!workflow.activity.canSummon || item.system.uses.spent >= Number(item.system.uses.max)) return warn("The summon needs an available use and permission to place its token.");
}

registerItemMacros({
    identifier: "mmmUncommonKnightlySeed",
    name: "Knightly Seed",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSummon}
    ]}
});

registerMedkitRule("knightlySeed", ["knightResult", "boundUncommon", "usedProfiles"], (item, changes, state) => {
    if (!state.boundUncommon) return;
    if (changes.system.uses) changes.system.uses.max = item.system.uses.max;
    keepSummonProfiles(item, changes);
});
