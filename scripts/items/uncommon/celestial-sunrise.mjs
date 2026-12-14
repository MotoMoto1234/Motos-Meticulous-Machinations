import {itemUse} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {state, update, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {lightEffect, restoreLights} from "../../lib/utilities/token.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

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
