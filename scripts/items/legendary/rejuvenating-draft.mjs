import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {restoreSpentHitDice, validateRejuvenatingDraftRecipient} from "../shared/rejuvenating-draft.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmLegendaryRejuvenatingDraft",
    name: "Rejuvenating Draft",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: validateRejuvenatingDraftRecipient},
            {pass: "rollFinished", priority: 50, macro: restoreSpentHitDice}
        ]
    }
});
