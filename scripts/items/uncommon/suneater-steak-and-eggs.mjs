import {prepareMealTrigger, serveMealTrigger} from "../shared/monster-meals.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

registerItemMacros({
    identifier: "mmmUncommonSuneaterSteakAndEggs",
    name: "Suneater Steak and Eggs",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
