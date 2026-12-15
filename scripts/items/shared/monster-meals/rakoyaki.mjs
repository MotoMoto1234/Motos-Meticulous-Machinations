import {data, mealValue} from "./recipes.mjs?mmm=809d70322e7e450942f5";
import {buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../register-item-macros.mjs?mmm=809d70322e7e450942f5";

let reviewedTargets = new WeakMap();

export async function refuseSpell(effect, workflow, token) {
    if (
        workflow.item.type !== "spell" ||
        (workflow.castData?.castLevel ?? workflow.item.system.level) > (mealValue(data(effect), 0, 1, 3)) ||
        !workflow.targets.has(token)
    )
        return;
    let reviewed = reviewedTargets.get(workflow) ?? new Set();
    if (reviewed.has(token)) return;
    reviewed.add(token);
    reviewedTargets.set(workflow, reviewed);
    let allow = await buttons(promptSession(effect.parent), effect.name, "Allow this spell to affect you?", [
        ["Remain protected", "block"],
        ["Allow", "allow"]
    ]);
    if (allow !== "allow" && !workflow.aborted && effect.parent?.effects.get(effect.id) === effect) {
        workflow.targets.delete(token);
        workflow.hitTargets?.delete(token);
    }
}

registerItemMacros({
    identifier: "mmmRefuseSpell",
    name: "Rakoyaki",
    midi: {
        actor: [
            {pass: "targetPreambleComplete", priority: 50, macro: async ({trigger, workflow}) => { await refuseSpell(trigger.entity, workflow, trigger.token); }}
        ]
    }
});
