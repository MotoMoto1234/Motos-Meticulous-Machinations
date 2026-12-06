import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, dice} from "../shared/consumable-activity.mjs";

async function applyCandy(w, p) {
    if ((await dice(w, "1d20")) === 1) {
        let n = await dice(w, "1d10");
        await chat(w, n <= 4 ? "Eye agate · 10 gp" : n <= 8 ? "Tiger’s eye · 10 gp" : "Amber · 100 gp");
    }
}

export {applyCandy};

export let candyActivities = {rollFinished: applyCandy};

registerItemMacros({
    identifier: "mmmCommonCandyXorn",
    name: "Candy Xorn",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
