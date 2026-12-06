import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, roll, state, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationFan(w, p) {
    let {item, name, target} = p;
    let actor = target ?? w.actor,
        flags = state(item);
    if (name !== "Reset at Dawn") {
        if (flags.broken) return warn("The fan has torn.");
        if (flags.fanUses && (await roll("1d100", item.name, actor)) <= 20 * flags.fanUses) {
            await item.setFlag(mod, "broken", true);
            return warn("The fan tears before the spell takes effect.");
        }
    }
}

async function extendedBenefitsFan(w, p) {
    let {item, name} = p,
        f = state(item);
    await item.setFlag(mod, "fanUses", name === "Reset at Dawn" ? 0 : (f.fanUses ?? 0) + 1);
}

export {extendedBenefitsFan, extendedPreparationFan};

export let fanActivities = {preItemRoll: extendedPreparationFan, rollFinished: extendedBenefitsFan};

registerItemMacros({
    identifier: "mmmUncommonWindFan",
    name: "Wind Fan",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
