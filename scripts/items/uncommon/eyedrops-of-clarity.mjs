import {itemUse, actionType} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {state, kind, change, remove, cure, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=2fbf96c57a942fd1079a";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function resolveEyes(target, item) {
    let old = kind(target, "eyeDrops");
    let baseline = state(old).baseline ?? target.system.attributes.senses.darkvision ?? 0;
    if (old) await remove(old);
    let parent = await effect(target, item, "Eyedrops of Clarity", 3600, {
        changes: [change("system.attributes.senses.darkvision", baseline + 30, 4)],
        flags: {uncommonKind: "eyeDrops", baseline}
    });
    if (parent) await grantAction(target, item, parent, "Sight-based Perception", actionType("special"), "mmmGrantSight");
}

async function checkSight(workflow) {
    await workflow.actor.rollSkill({skill: "prc", rolls: [{options: {advantage: true}}]});
}

registerItemMacros({
    identifier: "mmmUncommonEyedropsOfClarity",
    name: "Eyedrops of Clarity",
    midi: {
        item: itemUse({
            stock: manualStock("dbf0f6154188c076"),
            recipient: true,
            async rollFinished(w, {target, item}) {
                await cure(target, state(item).uncommon.cure);
                await resolveEyes(target, item);
            }
        })
    }
});

registerItemMacros({
    identifier: "mmmGrantSight",
    name: "Sight-based Perception",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(checkSight)}]}
});
