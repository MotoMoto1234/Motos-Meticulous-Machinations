import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {buttons, promptSession} from "../../../prompts.mjs";
import {data, utils} from "../../shared/monster-meals.mjs";

let suneaterSteakAndEggsLegendary = {flesh: "radiant", pick: ["blood", "egg"]};

export async function mealEnd(effect, token) {
    if (data(effect).id !== "suneaterSteakAndEggsLegendary") return;
    let sun = await buttons(promptSession(effect.parent), effect.name, "Did you spend this turn in sunlight?", [
        ["Yes", "yes"],
        ["No", "no"]
    ]);
    if (sun === "yes")
        await utils().workflowUtils.applyDamage(
            [token],
            (await new Roll(data(effect).uncommon ? "1d6" : "4d6").evaluate()).total,
            "healing"
        );
}

export {suneaterSteakAndEggsLegendary};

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
