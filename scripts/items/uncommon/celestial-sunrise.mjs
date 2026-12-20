import {itemUse} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {state, update, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {lightEffect, restoreLights} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function extendedBenefitsSunrise(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    await lightEffect(actor, item, item.name + " · Cone", 3600, 40, 80, lightCleanup, 53.13);
    await effect(actor, item, "Sight in Magical Darkness", 28800);
}

registerItemMacros({
    identifier: "mmmUncommonCelestialSunrise",
    name: "Celestial Sunrise",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsSunrise})
    }
});

let lightCleanup = registerEffectEnd("mmmEndSunriseLight", "Celestial Sunrise", e => restoreLights(state(e).commonEffect.lights, update));
