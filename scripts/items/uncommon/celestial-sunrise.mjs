import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, lightEffect} from "../../uncommon-consumables.mjs";

async function extendedBenefitsSunrise(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    await lightEffect(actor, item, item.name + " · Cone", 3600, 40, 80, 53.13);
    await effect(actor, item, "Sight in Magical Darkness", 28800);
}

export {extendedBenefitsSunrise};

export let sunriseActivities = {rollFinished: extendedBenefitsSunrise};

registerItemMacros({
    identifier: "mmmUncommonCelestialSunrise",
    name: "Celestial Sunrise",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
