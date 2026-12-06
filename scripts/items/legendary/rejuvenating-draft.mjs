import {registerItemMacros} from "../shared/register-item-macros.mjs";
import {restoreSpentHitDice as restoreSpentHitDiceHandler, validateRejuvenatingDraftRecipient as validateRejuvenatingDraftRecipientHandler} from "../uncommon/shared/rejuvenating-draft.mjs";

async function onValidateRejuvenatingDraftRecipient({workflow}) {
    return await validateRejuvenatingDraftRecipientHandler(workflow);
}

async function onRestoreSpentHitDice({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    let {DialogApp} = chrisPremades;
    return await restoreSpentHitDiceHandler(workflow, genericUtils, DialogApp);
}

registerItemMacros({
    identifier: "mmmLegendaryRejuvenatingDraft",
    name: "Rejuvenating Draft",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: onValidateRejuvenatingDraftRecipient},
            {pass: "rollFinished", priority: 50, macro: onRestoreSpentHitDice}
        ]
    }
});
