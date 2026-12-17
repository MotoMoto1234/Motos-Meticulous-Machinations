import {checkFeedTarget as checkFeedRecipient} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmCommonLanguageLore",
    name: "Language Lore",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});
