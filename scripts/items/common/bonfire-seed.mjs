import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {dice} from "../shared/consumable-activity.mjs";

async function applyBonfire(w, p) {
    p.seconds = 3600 * (await dice(w, "1d4", "Bonfire duration in hours"));
}

export {applyBonfire};

export let bonfireActivities = {rollFinished: applyBonfire};

registerItemMacros({
    identifier: "mmmCommonBonfireSeed",
    name: "Bonfire Seed",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
