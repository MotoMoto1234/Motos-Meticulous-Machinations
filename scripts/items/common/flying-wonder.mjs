import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export function prepareFlyingWonder(r, config, mod, a) {
    if (r.actorName === "Flying Wonder") {
        config.tokenUpdates["flags." + mod + ".clockworkItem"] = a.item.uuid;
        config.tokenUpdates["flags." + mod + ".windUpWonder"] = true;
    }
}

registerItemMacros({
    identifier: "mmmCommonFlyingWonder",
    name: "Flying Wonder",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
