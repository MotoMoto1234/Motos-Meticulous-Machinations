import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect} from "../../uncommon-consumables.mjs";

async function itemBenefitsJoy(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    await effect(actor, item, item.name, 3600, {changes: [change("system.abilities.cha.check.roll.mode", 1)]});
    await actor.shortRest();
}

export {itemBenefitsJoy};

export let joyActivities = {rollFinished: itemBenefitsJoy};

registerItemMacros({
    identifier: "mmmUncommonPhilterOfBoundlessJoy",
    name: "Philter of Boundless Joy",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
