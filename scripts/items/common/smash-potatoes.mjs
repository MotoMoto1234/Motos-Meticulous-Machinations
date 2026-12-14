import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {applyPreparedEffect, mark, state, update} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {attachGrantedItem, checkGrantedAction, moduleId as mod} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

import {warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

async function prepareSmash(w, p) {
    let {actor} = p;
    if ((state(actor).potatoes ?? 0) >= 3)
        return warn("Three Smash Potatoes have already been eaten since the last long rest.");
}

async function applySmash(actor) {
    await update(actor, {["flags." + mod + ".potatoes"]: (state(actor).potatoes ?? 0) + 1});
    let old = actor.effects.find((e) => mark(e).kind === "smash");
    if (old) {
        await update(old, {"duration.seconds": (old.duration.seconds ?? 3600) + 3600});
        return true;
    }
}

async function prepareUse(context) {
    return stageItemUse(context, prepareSmash);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    if (await applySmash(use.actor)) return;
    let parent = await applyPreparedEffect(workflow, use);
    if (!parent) return;
    await attachGrantedItem(use.actor, foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].grantedAction), parent);
}

registerItemMacros({
    identifier: "mmmCommonSmashPotatoes",
    name: "Smash Potatoes",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

registerItemMacros({
    identifier: "mmmSmashPotatoesAction",
    name: "Smash Potatoes",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction}
    ]}
});

Hooks.on("dnd5e.restCompleted", (actor, result, config) => {
    if (!state(actor).potatoes || ((config?.type ?? result.type) !== "long" && !result.longRest)) return;
    return update(actor, {["flags." + mod + ".potatoes"]: 0});
});
