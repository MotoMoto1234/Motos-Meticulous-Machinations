import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {restoreSpentHitDice, validateRejuvenatingDraftRecipient} from "../shared/rejuvenating-draft.mjs?mmm=c2c558221e75cd487e16";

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
