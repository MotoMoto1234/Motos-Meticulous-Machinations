import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {restoreSpentHitDice, validateRejuvenatingDraftRecipient} from "../shared/rejuvenating-draft.mjs?mmm=4f20b322f76d35425579";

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
