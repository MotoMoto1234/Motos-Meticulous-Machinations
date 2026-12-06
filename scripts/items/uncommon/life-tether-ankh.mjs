import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {update, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationAnkh(w, p) {
    let {item, target} = p;
    let actor = target ?? w.actor;
    if (!item.system.equipped || !actor.system.attributes.death.failure)
        return warn("Wear the ankh and use it after a failed death save.");
}

async function extendedBenefitsAnkh(w, p) {
    let actor = p.target ?? w.actor;

    let d = actor.system.attributes.death;
    await update(actor, {
        "system.attributes.death.failure": Math.max(0, d.failure - 1),
        "system.attributes.death.success": Math.min(3, d.success + 1)
    });
}

export {extendedBenefitsAnkh, extendedPreparationAnkh};

export let ankhActivities = {preItemRoll: extendedPreparationAnkh, rollFinished: extendedBenefitsAnkh};

registerItemMacros({
    identifier: "mmmUncommonLifeTetherAnkh",
    name: "Life Tether Ankh",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
