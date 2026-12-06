import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {mod} from "../../shared/monster-meals.mjs";

let tongueTwisterTartLegendary = {flesh: "thunder", pick: ["brain"]};

export function blockFurniture(activity) {
    if (!activity.actor?.effects.some((e) => !e.disabled && e.flags[mod]?.furniture)) return;
    if (
        activity.name === "Change Furniture Form" ||
        /^dash$/i.test(activity.name) ||
        /^dash$/i.test(activity.item.name)
    )
        return;
    ui.notifications.warn("Furniture form permits Dash and changing back.");
    return false;
}

export {tongueTwisterTartLegendary};

registerItemMacros({
    identifier: "mmmLegendaryTongueTwisterTart",
    name: "Tongue Twister Tart",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
