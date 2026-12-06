import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {remove, utils} from "../../uncommon-consumables.mjs";

export async function removePoisonParents(target) {
    for (let source of utils().actorUtils.getEffects(target)) {
        if (
            !source.active ||
            source.flags?.dae?.autoCreated ||
            source.statuses.has(CONFIG.specialStatusEffects.CONCENTRATING)
        )
            continue;
        if (utils().effectUtils.getConditions(source).has("poisoned") && source.parent.effects.has(source.id))
            await remove(source);
    }
}

registerItemMacros({
    identifier: "mmmUncommonKeoghtomsOintment",
    name: "Keoghtom's Ointment",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
