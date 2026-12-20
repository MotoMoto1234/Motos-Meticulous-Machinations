import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {targetType} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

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

registerItemMacros({
    identifier: "mmmUncommonSatchelOfBeastChow",
    name: "Satchel of Beast Chow",
    midi: {
        item: itemUse({stock: manualStock("db2ac11869d3fc98"), preItemRoll: extendedPreparationBeastChow})
    }
});
