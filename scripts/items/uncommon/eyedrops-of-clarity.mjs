import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect, granted, kind, remove, state} from "../../uncommon-consumables.mjs";

async function resolveEyes(target, item) {
    let old = kind(target, "eyeDrops");
    let baseline = state(old).baseline ?? target.system.attributes.senses.darkvision ?? 0;
    if (old) await remove(old);
    let parent = await effect(target, item, "Eyedrops of Clarity", 3600, {
        changes: [change("system.attributes.senses.darkvision", baseline + 30, 4)],
        flags: {uncommonKind: "eyeDrops", baseline}
    });
    if (parent) await granted(target, item, parent, "Sight-based Perception", "sight");
}

export {resolveEyes};

export async function checkSight(workflow) {
    await workflow.actor.rollSkill({skill: "prc", rolls: [{options: {advantage: true}}]});
}

registerItemMacros({
    identifier: "mmmUncommonEyedropsOfClarity",
    name: "Eyedrops of Clarity",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
