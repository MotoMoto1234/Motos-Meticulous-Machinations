import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect, kind, remove, update, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationSled(w, p) {
    let {name, target} = p;
    let actor = target ?? w.actor;
    if (name === "Accelerate Sled" && !kind(actor, "sled")) return warn("Activate the sled first.");
}

async function extendedBenefitsSled(w, p) {
    let {item, name, r} = p,
        actor = p.target ?? w.actor,
        mode = r.special;

    if (name.startsWith("Recharge")) await update(item, {"system.uses.spent": 0});
    else if (name === "Land" || name === "Step Off") {
        let e = kind(actor, mode);
        if (e) await remove(e);
    } else if (name === "Accelerate Sled") await actor.rollSkill({skill: "acr", target: 12});
    else
        await effect(actor, item, item.name, name === "Ride Outside Zone" ? 600 : null, {
            changes: [change("system.attributes.movement.fly", 30, 4)],
            flags: {uncommonKind: mode}
        });
}

export {extendedBenefitsSled, extendedPreparationSled};

export let sledActivities = {preItemRoll: extendedPreparationSled, rollFinished: extendedBenefitsSled};

registerItemMacros({
    identifier: "mmmUncommonSoarsled",
    name: "Soarsled",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
