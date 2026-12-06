import {prepareConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

registerItemMacros({
    identifier: "mmmUncommonDurability",
    name: "Durability",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger}
        ]
    }
});
