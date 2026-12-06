import {prepareStoneTrigger, resolveStoneTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export function willingTarget(workflow) {
    let target = workflow.targets.size === 1 && workflow.targets.first()?.actor;
    if (!target) ui.notifications.warn("Target one willing creature within 30 feet.");
    return target;
}

export async function shareProtection(plan, createBenefit, replacePrevious) {
    if (plan.target === plan.bearer) return;
    let effect = await createBenefit(plan, plan.bearer);
    if (effect) await replacePrevious(plan.bearer, effect);
}

registerItemMacros({
    identifier: "mmmUncommonPaintedVioletStone",
    name: "Painted Violet Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareStoneTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveStoneTrigger}
        ]
    }
});
