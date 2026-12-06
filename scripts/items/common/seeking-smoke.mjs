import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, grant, utility} from "../shared/consumable-activity.mjs";

export async function coatTarget(w, t) {
    let e = await effect(t.actor, w.item, "Seeking Smoke · visible smoke", 60);
    let a = utility("HideInSmokeCheck", "Hide while Coated");
    await grant(t.actor, w.item, e, [{activity: a, rule: {name: a.name, skill: "ste", disadvantage: true}}]);
}

registerItemMacros({
    identifier: "mmmCommonSeekingSmoke",
    name: "Seeking Smoke",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
