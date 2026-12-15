import {itemUse, roll, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {state} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let resetAtDawnId = "4f5c548654299cf3";

async function extendedPreparationFan(w, p) {
    let {item, id, target} = p;
    let actor = target ?? w.actor,
        flags = state(item);
    if (id !== resetAtDawnId) {
        if (flags.broken) return warn("The fan has torn.");
        if (flags.fanUses && (await roll("1d100", item.name, actor)) <= 20 * flags.fanUses) {
            await item.setFlag(mod, "broken", true);
            return warn("The fan tears before the spell takes effect.");
        }
    }
}

async function extendedBenefitsFan(w, p) {
    let {item, id} = p,
        f = state(item);
    await item.setFlag(mod, "fanUses", id === resetAtDawnId ? 0 : (f.fanUses ?? 0) + 1);
}

registerItemMacros({
    identifier: "mmmUncommonWindFan",
    name: "Wind Fan",
    midi: {
        item: itemUse({preItemRoll: extendedPreparationFan, rollFinished: extendedBenefitsFan})
    }
});
