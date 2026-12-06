import {checkFeedTarget as checkFeedRecipient} from "../shared/consumable-triggers.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

registerItemMacros({
    identifier: "mmmCommonIncoming",
    name: "Incoming!",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});
