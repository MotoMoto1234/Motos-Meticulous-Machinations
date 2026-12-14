import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let roll = await new Roll("1d3 + 3").evaluate();
    await roll.toMessage({flavor: workflow.item.name});
    let remaining = roll.total;
    let chosen = new Map();
    let session = promptSession(actor);
    while (remaining > 0) {
        let offered = [];
        for (let level = 1; level <= Math.min(5, remaining); level++) {
            let slot = actor.system.spells["spell" + level];
            if (slot && slot.max - slot.value > (chosen.get(level) ?? 0)) offered.push(["Level " + level, String(level)]);
        }
        if (!offered.length) break;
        let choice = await buttons(session, workflow.item.name, "Choose an expended slot. Levels remaining: " + remaining, [...offered, ["Finish", "done"]]);
        if (!offered.some(([, key]) => key === choice)) break;
        let level = Number(choice);
        chosen.set(level, (chosen.get(level) ?? 0) + 1);
        remaining -= level;
    }
    let updates = {};
    for (let [level, count] of chosen) {
        let slot = actor.system.spells["spell" + level];
        if (slot.value < slot.max) updates["system.spells.spell" + level + ".value"] = Math.min(slot.max, slot.value + count);
    }
    if (Object.keys(updates).length) await chrisPremades.utils.genericUtils.update(actor, updates);
}

registerItemMacros({
    identifier: "mmmRarePotionOfSpellRecovery",
    name: "Potion of Spell Recovery",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});
