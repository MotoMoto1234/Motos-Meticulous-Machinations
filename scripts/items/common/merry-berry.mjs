import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function prepareBerry(w, p) {
    if (w.activity.name.includes("Raw")) {
        p.seconds = 0;
        p.grants = [];
    }
}

export {prepareBerry};

export let berryActivities = {preItemRoll: prepareBerry};

registerItemMacros({
    identifier: "mmmCommonMerryBerry",
    name: "Merry Berry",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
