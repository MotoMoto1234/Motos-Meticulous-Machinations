import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {grantConsumableAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
let applied = new WeakSet();
async function coat({workflow}) {
    if (workflow.aborted || applied.has(workflow)) return;
    applied.add(workflow);
    for (let target of workflow.failedSaves ?? []) {
        if (!target.actor || !workflow.saveDisplayData?.some(entry => entry.target?.id === target.id && Number.isFinite(Number.parseFloat(entry.rollTotal)))) continue;
        await grantConsumableAction(target.actor, workflow.item, foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].grantedAction));
    }
}
async function hide(context) {
    if (!await checkGrantedAction(context)) await context.workflow.actor.rollSkill({skill: "ste", ability: "dex", rolls: [{options: {disadvantage: true}}]});
    return true;
}

registerItemMacros({
    identifier: "mmmCommonSeekingSmoke",
    name: "Seeking Smoke",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: coat}
    ]}
});

registerItemMacros({
    identifier: "mmmHideInSmoke",
    name: "Seeking Smoke",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: hide}
    ]}
});
