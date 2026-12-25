import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let roll = await new Roll("1d3 + 3").evaluate();
    await roll.toMessage({flavor: workflow.item.name});
    let remaining = roll.total;
    let pools = Object.entries(actor.system.spells ?? {})
        .filter(([key, slot]) => /^(spell[1-5]|pact)$/.test(key) &&
            Number.isInteger(slot.level) && slot.level >= 1 && slot.level <= 5)
        .map(([key, slot]) => ({key, level: slot.level, count: 0}));
    let session = promptSession(actor);
    while (remaining > 0) {
        let offered = pools.filter(({key, level, count}) => {
            let slot = actor.system.spells[key];
            return level <= remaining && slot?.level === level && slot.max - slot.value > count;
        });
        if (!offered.length) {
            if (remaining === roll.total)
                ui.notifications.info(`${workflow.item.name} rolled ${remaining}. No expended slot of level ${Math.min(5, remaining)} or lower is available.`);
            break;
        }
        let choices = offered.map(({key, level}) => [key === "pact" ? `Pact Magic (Level ${level})` : `Level ${level}`, key]);
        let choice = await buttons(session, workflow.item.name, "Choose an expended slot. Levels remaining: " + remaining, [...choices, ["Finish", "done"]]);
        let pool = offered.find(({key}) => key === choice);
        if (!pool) break;
        pool.count++;
        remaining -= pool.level;
    }
    let updates = {};
    for (let {key, level, count} of pools) {
        if (!count) continue;
        let slot = actor.system.spells[key];
        if (slot?.level === level && slot.value < slot.max)
            updates[`system.spells.${key}.value`] = Math.min(slot.max, slot.value + count);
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
