import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, roll, state, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationPropeller(w, p) {
    let {item} = p;
    let flags = state(item);
    if (flags.broken) return warn("The helm has lost its magic.");
}

async function extendedBenefitsPropeller(w, p) {
    let {item, name} = p,
        actor = p.target ?? w.actor;
    if (name.startsWith("Check")) {
        if ((await roll("1d2", item.name, actor)) === 1) {
            await item.setFlag(mod, "broken", true);
            ui.notifications.info("The propeller loses its magic.");
        }
    }
}

export {extendedBenefitsPropeller, extendedPreparationPropeller};

export let propellerActivities = {
    preItemRoll: extendedPreparationPropeller,
    rollFinished: extendedBenefitsPropeller
};

registerItemMacros({
    identifier: "mmmUncommonPropellerHelm",
    name: "Propeller Helm",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
