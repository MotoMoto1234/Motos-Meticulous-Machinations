import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, labels, pick} from "../shared/consumable-activity.mjs";

async function prepareArmorProf(w, p) {
    let options = labels(CONFIG.DND5E.armorProficiencies).filter(([, key]) => key !== "shl");
    let key = await pick(w, "Choose armor proficiency.", options);
    if (!options.some(([, armor]) => key === armor)) return true;
    p.changes.push(change("system.traits.armorProf.value", key, 2));
}

export {prepareArmorProf};

export let armorProfActivities = {preItemRoll: prepareArmorProf};

registerItemMacros({
    identifier: "mmmCommonSpiritOfSalyri",
    name: "Spirit of Salyri",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
