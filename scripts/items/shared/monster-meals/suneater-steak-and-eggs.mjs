import {data, mealValue} from "./recipes.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let reviewedTurns = new WeakMap();

export async function mealEnd(effect, token) {
    if (data(effect).id !== "suneaterSteakAndEggsLegendary") return;
    let combat = game.combat;
    if (combat?.started) {
        let turn = [combat.id, combat.round, combat.turn].join(".");
        if (reviewedTurns.get(effect) === turn) return;
        reviewedTurns.set(effect, turn);
    }
    let sun = await buttons(promptSession(effect.parent), effect.name, "Did you spend this turn in sunlight?", [
        ["Yes", "yes"],
        ["No", "no"]
    ]);
    if (sun === "yes" && effect.parent?.effects.get(effect.id) === effect)
        await chrisPremades.utils.workflowUtils.applyDamage(
            [token],
            (await new Roll(mealValue(data(effect), "1d6", "2d6", "4d6")).evaluate()).total,
            "healing"
        );
}
