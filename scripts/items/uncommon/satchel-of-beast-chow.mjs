import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {targetType} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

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
