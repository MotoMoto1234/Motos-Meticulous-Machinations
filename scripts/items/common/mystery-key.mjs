import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {chat, dice, owned} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {spendOne} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

async function applyKey(w, p) {
    let source = owned(w);
    if ((await dice(w, "1d20")) === 1 && source) {
        await chat(w, "The lock opens and the key disappears.");
        await spendOne(source);
    } else await chat(w, "The lock remains closed.");
}

export {applyKey};

async function prepareUse(context) {
    return stageItemUse(context);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyKey(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonMysteryKey",
    name: "Mystery Key",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
