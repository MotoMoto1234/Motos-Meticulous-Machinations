import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, selectDocument, state, update, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationReadyGunk(w, p) {
    let {item, name, target} = p;
    let actor = target ?? w.actor,
        flags = state(item);

    if (name === "Treat Gear") {
        if (flags.boundGear) return warn("This paste has already been applied.");
        p.gear = await selectDocument(
            w.actor,
            item,
            "Choose the hand-held item to treat.",
            actor.items.filter((i) => i !== item && ["weapon", "equipment", "tool"].includes(i.type))
        );
        if (!p.gear) return true;
    } else {
        p.gear = actor.items.get(flags.boundGear);
        if (!p.gear) return warn("The bound item must be present on the user's sheet.");
    }
}

async function extendedBenefitsReadyGunk(w, p) {
    let {item, name} = p;

    if (name === "Treat Gear") await item.setFlag(mod, "boundGear", p.gear.id);
    else await update(p.gear, {"system.equipped": true});
}

export {extendedBenefitsReadyGunk, extendedPreparationReadyGunk};

export let readyGunkActivities = {
    preItemRoll: extendedPreparationReadyGunk,
    rollFinished: extendedBenefitsReadyGunk
};

registerItemMacros({
    identifier: "mmmUncommonReadyGunk",
    name: "Ready Gunk",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
