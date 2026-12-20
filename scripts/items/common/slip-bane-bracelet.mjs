import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {ask, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {chat, owned} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

async function prepareFall(w, p) {
    let item = owned(w);

    let response = await ask(promptSession(w.actor), {
        title: item.name,
        content: "Enter the falling damage before applying it.",
        inputs: [["number", [{name: "damage", label: "Incoming damage"}]]],
        buttons: "okCancel"
    });
    let n = Number(response?.damage);
    if (!response?.buttons || !Number.isSafeInteger(n) || n <= 0) return true;
    p.fall = Math.floor(n / 2);
}

async function applyFall(w, p) {
    await chat(w, "Apply " + p.fall + " falling damage after the reaction.");
}

export {applyFall, prepareFall};

async function prepareUse(context) {
    if (await checkStock(context)) return true;
    return stageItemUse(context, prepareFall);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyFall(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonSlipBaneBracelet",
    name: "Slip-Bane Bracelet",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
