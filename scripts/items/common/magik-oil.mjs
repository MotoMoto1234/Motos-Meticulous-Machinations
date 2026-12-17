import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

import {chat, pick, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {update} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function prepareSocket(w, p) {
    let {actor} = p;

    let choices = actor.items.filter((i) => ["weapon", "equipment", "loot", "tool", "consumable", "container"].includes(i.type));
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
    if (!gear) return;
    let patch = {"flags.motos-meticulous-machinations.magikOil": true};
    if (gear.type === "weapon") patch["system.properties"] = [...new Set([...gear.system.properties, "mgc"])];
    else if (gear.type === "equipment" && gear.system.properties.has("stealthDisadvantage"))
        patch["system.properties"] = [...gear.system.properties].filter(key => key !== "stealthDisadvantage");
    await update(gear, patch);
    if (!gear.effects.some(e => e.flags["motos-meticulous-machinations"]?.magikOil))
        await gear.createEmbeddedDocuments("ActiveEffect", [{
            name: "Magik Oil · acidproof metal, nonflammable wood and cloth (strong magic can overcome)",
            img: w.item.img, transfer: false, changes: [], flags: {"motos-meticulous-machinations": {magikOil: true}}
        }]);
    await chat(w, gear.name + " is protected. Strong magic such as a 6th-level spell can overcome the protection.");
}

export {applySocket, prepareSocket};

async function prepareUse(context) {
    return stageItemUse(context, prepareSocket);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applySocket(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonMagikOil",
    name: "Magik Oil",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
