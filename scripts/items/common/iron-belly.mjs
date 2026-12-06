import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {update} from "../shared/consumable-activity.mjs";

async function applyTemp5(w, p) {
    let {actor} = p;
    if ((actor.system.attributes.hp.temp ?? 0) < 5) await update(actor, {"system.attributes.hp.temp": 5});
}

export {applyTemp5};

export let temp5Activities = {rollFinished: applyTemp5};

registerItemMacros({
    identifier: "mmmCommonIronBelly",
    name: "Iron Belly",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
