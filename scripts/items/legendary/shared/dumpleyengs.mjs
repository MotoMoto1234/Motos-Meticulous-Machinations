import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

let dumpleyengsLegendary = {
    pick: ["blood", "heart"],
    senses: "Detect Magic 180 ft; sense matching hearts within one mile",
    spell: "Daydream"
};

export {dumpleyengsLegendary};

registerItemMacros({
    identifier: "mmmLegendaryDumpleyengs",
    name: "Dumpleyengs",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
