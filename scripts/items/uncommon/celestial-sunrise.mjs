import {itemUse} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {state, update, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {lightEffect, restoreLights} from "../../lib/utilities/token.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
