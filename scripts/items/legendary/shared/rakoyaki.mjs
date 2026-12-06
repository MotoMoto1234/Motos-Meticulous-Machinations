import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {buttons, promptSession} from "../../../prompts.mjs";
import {data} from "../../shared/monster-meals.mjs";

let rakoyakiLegendary = {pick: ["blood"], brain: "fiend"};

let rakoyakiLegendaryTrigger = "mmmRefuseSpell";

export async function refuseSpell(effect, workflow, token) {
    if (
        workflow.item.type !== "spell" ||
        (workflow.castData?.castLevel ?? workflow.item.system.level) > (data(effect)?.uncommon ? 0 : 3) ||
        !workflow.targets.has(token)
    )
        return;
    let allow = await buttons(promptSession(effect.parent), effect.name, "Allow this spell to affect you?", [
        ["Remain protected", "block"],
        ["Allow", "allow"]
    ]);
    if (allow !== "allow") {
        workflow.targets.delete(token);
        workflow.hitTargets?.delete(token);
    }
}

export {rakoyakiLegendary, rakoyakiLegendaryTrigger};

registerItemMacros({
    identifier: "mmmLegendaryRakoyaki",
    name: "Rakoyaki",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmRefuseSpell",
    name: "Rakoyaki",
    midi: {
        actor: [
            {pass: "targetPreambleComplete", priority: 50, macro: async ({trigger, workflow}) => { await refuseSpell(trigger.entity, workflow, trigger.token); }}
        ]
    }
});
