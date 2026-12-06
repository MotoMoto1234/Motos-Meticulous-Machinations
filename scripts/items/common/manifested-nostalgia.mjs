import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change} from "../shared/consumable-activity.mjs";

async function applyChild(w, p) {
    let {actor} = p;
    let sizes = Object.keys(CONFIG.DND5E.actorSizes),
        index = sizes.indexOf(actor.system.traits.size);
    if (index > sizes.indexOf("sm")) p.changes.push(change("system.traits.size", sizes[index - 1]));
}

export {applyChild};

export let childActivities = {rollFinished: applyChild};

registerItemMacros({
    identifier: "mmmCommonManifestedNostalgia",
    name: "Manifested Nostalgia",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
