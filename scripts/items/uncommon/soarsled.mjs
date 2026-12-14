import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {kind, change, update, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let rideOutsideZoneId = "3de2b8edf4d45f6f";
let accelerateSledId = "b083a5e6d545718f";
let stepOffId = "c60767e63fb0e907";
let rechargeInManifestZoneId = "3539a984f81d4a8d";

async function extendedPreparationSled(w, p) {
    let {id, target} = p;
    let actor = target ?? w.actor;
    if (id === accelerateSledId && !kind(actor, "sled")) return warn("Activate the sled first.");
}

async function extendedBenefitsSled(w, p) {
    let {item, id} = p;
    let actor = p.target ?? w.actor;

    if (id === rechargeInManifestZoneId) await update(item, {"system.uses.spent": 0});
    else if (id === stepOffId) {
        let e = kind(actor, "sled");
        if (e) await remove(e);
    } else if (id === accelerateSledId) await actor.rollSkill({skill: "acr", target: 12});
    else
        await effect(actor, item, item.name, id === rideOutsideZoneId ? 600 : null, {
            changes: [change("system.attributes.movement.fly", 30, 4)],
            flags: {uncommonKind: "sled"}
        });
}

registerItemMacros({
    identifier: "mmmUncommonSoarsled",
    name: "Soarsled",
    midi: {
        item: itemUse({preItemRoll: extendedPreparationSled, rollFinished: extendedBenefitsSled})
    }
});
