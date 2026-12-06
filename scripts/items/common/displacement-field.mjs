import {checkFeedTarget as checkFeedRecipient} from "../shared/consumable-triggers.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

registerItemMacros({
    identifier: "mmmCommonDisplacementField",
    name: "Displacement Field",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});
