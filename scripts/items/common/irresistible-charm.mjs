import {checkFeedTarget as checkFeedRecipient} from "../shared/consumable-triggers.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

registerItemMacros({
    identifier: "mmmCommonIrresistibleCharm",
    name: "Irresistible Charm",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});
