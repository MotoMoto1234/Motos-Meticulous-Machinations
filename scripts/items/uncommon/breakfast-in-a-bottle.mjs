import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {state, kind, update, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

function prepareBreakfast(w, {item, target}) {
    if (game.time.worldTime - state(item).opened >= 86400 || kind(target, "breakfast"))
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

registerItemMacros({
    identifier: "mmmUncommonBreakfastInABottle",
    name: "Breakfast in a Bottle",
    midi: {
        item: itemUse({
            stock: manualStock("ff861ac32687558c"),
            recipient: true,
            preItemRoll: prepareBreakfast,
            rollFinished: (w, {target, item}) => resolveBreakfast(target, item)
        })
    }
});
