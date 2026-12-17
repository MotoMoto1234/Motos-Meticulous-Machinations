import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {restoreSpentHitDice, validateRejuvenatingDraftRecipient} from "../shared/rejuvenating-draft.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
