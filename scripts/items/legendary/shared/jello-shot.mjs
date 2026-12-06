import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

let jelloShotLegendary = {blood: "ooze", fatReduction: "Jello Shot"};

export {jelloShotLegendary};

registerItemMacros({
    identifier: "mmmLegendaryJelloShot",
    name: "Jello Shot",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
