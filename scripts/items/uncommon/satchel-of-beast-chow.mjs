import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {targetType} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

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
