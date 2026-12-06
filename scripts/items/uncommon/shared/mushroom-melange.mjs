import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

registerItemMacros({
    identifier: "mmmUncommonMushroomMelange",
    name: "Mushroom Mélange",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
