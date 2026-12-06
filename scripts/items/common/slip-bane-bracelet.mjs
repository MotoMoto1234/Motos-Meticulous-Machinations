import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {ask, promptSession} from "../../prompts.mjs";
import {chat, owned} from "../shared/consumable-activity.mjs";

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

export let fallActivities = {preItemRoll: prepareFall, rollFinished: applyFall};

registerItemMacros({
    identifier: "mmmCommonSlipBaneBracelet",
    name: "Slip-Bane Bracelet",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
