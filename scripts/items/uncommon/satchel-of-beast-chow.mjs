import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {targetType, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationBeastChow(w, p) {
    let {target} = p;
    let actor = target ?? w.actor;
    if (
        !target ||
        !["beast", "monstrosity"].includes(targetType(actor)) ||
        actor.system.details.cr > 2 ||
        actor.system.abilities.int.value > 3
    )
        return warn("Choose a beast or monstrosity of CR 2 or less and Intelligence 3 or less.");
}

export {extendedPreparationBeastChow};

export let beastChowActivities = {preItemRoll: extendedPreparationBeastChow};

registerItemMacros({
    identifier: "mmmUncommonSatchelOfBeastChow",
    name: "Satchel of Beast Chow",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
