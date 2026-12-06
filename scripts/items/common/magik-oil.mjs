import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, pick, update, warn} from "../shared/consumable-activity.mjs";

async function prepareSocket(w, p) {
    let {actor} = p;

    let choices = actor.items.filter((i) => i.type === "weapon" || i.type === "equipment");
    if (!choices.length) return warn("No eligible equipment is on the user's sheet.");
    p.flags.weapon = await pick(
        w,
        "Choose the item to treat.",
        choices.map((i) => [i.name, i.id])
    );
    if (!actor.items.has(p.flags.weapon)) return true;
}

async function applySocket(w, p) {
    let {actor} = p;
    let gear = actor.items.get(p.flags.weapon);
    if (gear?.type === "weapon")
        await update(gear, {"system.properties": [...new Set([...gear.system.properties, "mgc"])]});
    else if (gear?.type === "equipment")
        await update(gear, {
            "system.properties": [...gear.system.properties].filter(
                (s) => s !== "stealthDisadvantage" && s !== "stealthDisadv"
            ),
            "system.stealth": false
        });
    await chat(w, "Socketed equipment resists acid corrosion and ordinary burning.");
}

export {applySocket, prepareSocket};

export let socketActivities = {preItemRoll: prepareSocket, rollFinished: applySocket};

registerItemMacros({
    identifier: "mmmCommonMagikOil",
    name: "Magik Oil",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
