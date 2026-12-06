import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mark, mod, state, update, warn} from "../shared/consumable-activity.mjs";

async function prepareSmash(w, p) {
    let {actor} = p;
    if ((state(actor).potatoes ?? 0) >= 3)
        return warn("Three Smash Potatoes have already been eaten since the last long rest.");
}

async function applySmash(w, p) {
    let {actor} = p;
    await update(actor, {["flags." + mod + ".potatoes"]: (state(actor).potatoes ?? 0) + 1});
    let old = actor.effects.find((e) => mark(e).kind === "smash");
    if (old) {
        await update(old, {"duration.seconds": (old.duration.seconds ?? 3600) + 3600});
        return true;
    }
}

export {applySmash, prepareSmash};

export let smashActivities = {preItemRoll: prepareSmash, rollFinished: applySmash};

registerItemMacros({
    identifier: "mmmCommonSmashPotatoes",
    name: "Smash Potatoes",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
