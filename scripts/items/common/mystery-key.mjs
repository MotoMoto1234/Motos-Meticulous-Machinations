import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, dice, owned, spendOne} from "../shared/consumable-activity.mjs";

async function applyKey(w, p) {
    let source = owned(w);
    if ((await dice(w, "1d20")) === 1 && source) {
        await chat(w, "The lock opens and the key disappears.");
        await spendOne(source);
    } else await chat(w, "The lock remains closed.");
}

export {applyKey};

export let keyActivities = {rollFinished: applyKey};

registerItemMacros({
    identifier: "mmmCommonMysteryKey",
    name: "Mystery Key",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
