import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, update, warn} from "../../uncommon-consumables.mjs";

async function prepareBreakfast() {
    return warn("The food has spoiled or the recipient already benefited before their next long rest.");
}

async function resolveBreakfast(target, item) {
    let e = await effect(target, item, item.name, 86400, {
        flags: {uncommonKind: "breakfast"},
        expires: ["longRest"]
    });
    if (e && target.system.attributes.exhaustion > 0)
        await update(target, {"system.attributes.exhaustion": target.system.attributes.exhaustion - 1});
}

export {prepareBreakfast, resolveBreakfast};

registerItemMacros({
    identifier: "mmmUncommonBreakfastInABottle",
    name: "Breakfast in a Bottle",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
