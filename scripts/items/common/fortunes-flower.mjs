import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, dice} from "../shared/consumable-activity.mjs";

async function applyFlower(w, p) {
    if ((await dice(w, "1d20")) === 1) {
        await chat(w, "Augury reveals the omen. On suitable ground new flowers emerge in 30 days.");
        await dice(w, "1d6", "New flowers");
    }
}

export {applyFlower};

export let flowerActivities = {rollFinished: applyFlower};

registerItemMacros({
    identifier: "mmmCommonFortunesFlower",
    name: "Fortune's Flower",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
