import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {warn} from "../shared/consumable-activity.mjs";

async function prepareHel(w, p) {
    return warn("Carry this coin. Its magic resolves when you roll a death save on the sheet.");
}

export {prepareHel};

export function registerHelsCoinDeathSave(state, spendOne) {
    Hooks.on("dnd5e.rollDeathSave", (rolls, details) => {
        let actor = details.subject,
            coins = actor.items.filter((i) => state(i).common?.special === "hel" && i.system.quantity > 0);
        let count = coins.reduce((n, i) => n + i.system.quantity, 0),
            success = rolls[0].total >= (rolls[0].options.target ?? 10);
        if (!count || success !== count > 1) return;
        let d = actor.system.attributes.death;
        details.updates = success
            ? {"system.attributes.death.failure": Math.min(3, d.failure + 1)}
            : d.success >= 2
              ? {"system.attributes.death.success": 0, "system.attributes.death.failure": 0}
              : {"system.attributes.death.success": d.success + 1};
        details.chatString =
            success && d.failure >= 2
                ? "DND5E.DeathSaveFailure"
                : !success && d.success >= 2
                  ? "DND5E.DeathSaveSuccess"
                  : null;
        void spendOne(coins[0]);
    });
}

export let helActivities = {preItemRoll: prepareHel};

registerItemMacros({
    identifier: "mmmCommonHelsCoin",
    name: "Hel's Coin",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
