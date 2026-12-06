import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, mark} from "../shared/consumable-activity.mjs";

async function applyCatEyes(w, p) {
    let {actor} = p;
    let old = actor.effects.find((e) => !e.disabled && mark(e).kind === "catEyes");
    let d = mark(old).priorDarkvision ?? actor.system.attributes.senses.darkvision ?? 0;
    p.flags.priorDarkvision = d;
    p.changes.push(change("system.attributes.senses.darkvision", d ? d + 30 : 60, 4));
}

export {applyCatEyes};

export let catEyesActivities = {rollFinished: applyCatEyes};

registerItemMacros({
    identifier: "mmmCommonCatsEye",
    name: "Cat's Eye",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
