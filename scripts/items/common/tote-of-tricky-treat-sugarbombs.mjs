import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, dice, utility} from "../shared/consumable-activity.mjs";

async function applyTreat(w, p) {
    let {actor} = p;
    let n = await dice(w, "1d20");
    p.label = treats[n - 1];
    if (n === 1) {
        let [save] = (await actor.rollSavingThrow({ability: "con", target: 13})) ?? [];
        if (!save || save.total >= 13) return true;
        p.expires = ["turnEnd"];
        p.seconds = 6;
    }
    if (n === 10) p.changes.push(change("ATL.light.bright", 10, 4), change("ATL.light.dim", 20, 4));
    if (n === 17) {
        p.flags.singing = true;
        p.grants.push({
            rule: {name: "Perform by Singing", skill: "prf", singing: true, normal: true},
            activity: utility("SingingSugarbomb", "Perform by Singing")
        });
    }
    if (n === 19)
        p.changes.push(
            change("system.attributes.senses.darkvision", (actor.system.attributes.senses.darkvision ?? 0) + 30, 4)
        );
}

let treats = [
    "Retch on your next turn",
    "Illusory skull",
    "Ash and blood flavors",
    "Hollow eyes",
    "Shifting ear colors",
    "Hair falls out and regrows",
    "Maniacal laughter",
    "Serpent pupils",
    "Phantom fly",
    "Orange skin and glowing eyes",
    "Confetti and laughter",
    "Tiny bat wings",
    "Sense nearest pumpkin within 1 mile",
    "Friendly corvids",
    "Friendly wizard hat",
    "Neutralize alcohol",
    "Golden singing voice",
    "Nostalgic flavors",
    "Darkvision",
    "Sense possession and see invisible creatures"
];

export {applyTreat};

export let treatActivities = {rollFinished: applyTreat};

registerItemMacros({
    identifier: "mmmCommonToteOfTrickyTreatSugarbombs",
    name: "Tote of Tricky Treat Sugarbombs",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
