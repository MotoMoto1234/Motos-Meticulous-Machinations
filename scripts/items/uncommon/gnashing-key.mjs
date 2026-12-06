import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {ask, promptSession} from "../../prompts.mjs";
import {roll, update, warn} from "../../uncommon-consumables.mjs";

async function itemPreparationKey(w, p) {
    let {item} = p;

    if (item.system.uses.spent) return warn("The key is broken.");
    let a = await ask(promptSession(w.actor), {
        title: item.name,
        content: "What is the lock’s DC?",
        inputs: [["number", [{name: "dc", label: "Lock DC"}]]],
        buttons: "okCancel"
    });
    if (!a?.buttons || !Number.isInteger(Number(a.dc)) || Number(a.dc) < 1) return true;
    p.dc = Number(a.dc);
}

async function itemBenefitsKey(w, p) {
    let {item} = p;

    let chance = Math.max(0, 5 * (p.dc - 15));
    if (chance > 0 && (await roll("1d100", item.name, w.actor)) <= chance) {
        await update(item, {"system.uses.spent": 1});
        ui.notifications.info("The key breaks and jams the lock.");
    } else ui.notifications.info("The key opens the lock.");
}

export {itemBenefitsKey, itemPreparationKey};

export let keyActivities = {beforeTargetCheck: itemPreparationKey, rollFinished: itemBenefitsKey};

registerItemMacros({
    identifier: "mmmUncommonGnashingKey",
    name: "Gnashing Key",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
