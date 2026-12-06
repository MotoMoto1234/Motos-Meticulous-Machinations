import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, dice} from "../shared/consumable-activity.mjs";

async function applyTea(w, p) {
    let n = await dice(w, "1d8");
    p.label = teaResults[n - 1];
    if (n === 2) p.label += (await dice(w, "1d2")) === 1 ? " · hot" : " · cold";
    if (n === 3) p.seconds = 1;
    if (n === 5) {
        await chat(w, "Move the drinker 5 feet to an adjacent unoccupied space.");
        p.seconds = 0;
    }
    if (n === 8) {
        let inches = await dice(w, "1d12");
        p.label += (inches % 2 ? " · shorter by " : " · taller by ") + inches + " inches";
    }
}

let teaResults = [
    "Illusory salt water",
    "Sudden heat or cold",
    "Momentary freeze",
    "Speak with animals",
    "Teleport 5 ft to an adjacent open space",
    "Gray clothing",
    "Static shocks",
    "Inverted colors and altered height"
];

export {applyTea};

export let teaActivities = {rollFinished: applyTea};

registerItemMacros({
    identifier: "mmmCommonOrosteadIcedTea",
    name: "Orostead Iced Tea",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
