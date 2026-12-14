import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {kind, change, update, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let deployWingsId = "utilityWingwearI";
let landId = "5467f82aa4ab7505";
let rechargeInAirNodeId = "b8f272051c8671c9";

async function extendedPreparationWingwear(w, p) {
    let {id, target} = p;
    let actor = target ?? w.actor;
    if (id === deployWingsId && kind(actor, "wingwear")) return warn("The wings are already deployed.");
}

async function extendedBenefitsWingwear(w, p) {
    let {item, id} = p;
    let actor = p.target ?? w.actor;

    if (id === rechargeInAirNodeId) await update(item, {"system.uses.spent": 0});
    else if (id === landId) {
        let e = kind(actor, "wingwear");
        if (e) await remove(e);
    } else
        await effect(actor, item, item.name, null, {
            changes: [change("system.attributes.movement.fly", 30, 4)],
            flags: {uncommonKind: "wingwear"}
        });
}

registerItemMacros({
    identifier: "mmmUncommonWingwear",
    name: "Wingwear",
    midi: {
        item: itemUse({preItemRoll: extendedPreparationWingwear, rollFinished: extendedBenefitsWingwear})
    }
});
