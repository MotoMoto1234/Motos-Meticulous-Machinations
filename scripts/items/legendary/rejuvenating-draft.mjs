import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {restoreSpentHitDice, validateRejuvenatingDraftRecipient} from "../shared/rejuvenating-draft.mjs?mmm=e2c636f045d744196ea5";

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
