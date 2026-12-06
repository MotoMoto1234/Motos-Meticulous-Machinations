import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

let mushroomMelangeLegendary = {
    fatReduction: "Mushroom Mélange",
    senses: "Sense corpses within one mile; Speak with Plants"
};

export {mushroomMelangeLegendary};

registerItemMacros({
    identifier: "mmmLegendaryMushroomMelange",
    name: "Mushroom Mélange",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
