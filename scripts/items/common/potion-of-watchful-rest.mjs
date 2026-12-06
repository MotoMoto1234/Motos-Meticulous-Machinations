import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {pick} from "../shared/consumable-activity.mjs";

async function prepareWatch(w, p) {
    if (
        (await pick(w, "Does this creature require sleep?", [
            ["Requires sleep", "yes"],
            ["Does not require sleep", "no"]
        ])) !== "yes"
    )
        p.seconds = 0;
}

export {prepareWatch};

export let watchActivities = {preItemRoll: prepareWatch};

registerItemMacros({
    identifier: "mmmCommonPotionOfWatchfulRest",
    name: "Potion of Watchful Rest",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
