import {prepareMealTrigger, serveMealTrigger} from "../shared/monster-meals.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmLegendarySuneaterSteakAndEggs",
    name: "Suneater Steak and Eggs",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
