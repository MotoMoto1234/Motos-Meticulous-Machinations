import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onCheckTheRecipient({workflow}) {
    return CONFIG.MachinationsSeveredReaction.checkRecipient(workflow);
}

registerItemMacros({
    identifier: "mmmRareSeveredReaction",
    name: "Severed Reaction",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onCheckTheRecipient}
        ]
    }
});
