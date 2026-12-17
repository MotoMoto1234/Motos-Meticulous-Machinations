import {stoneActivities} from "../shared/painted-stones.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

function willingTarget(workflow) {
    let target = workflow.targets.size === 1 && workflow.targets.first()?.actor;
    if (!target) ui.notifications.warn("Target one willing creature within 30 feet.");
    return target;
}

async function shareProtection(plan, createBenefit, replacePrevious) {
    if (plan.target === plan.bearer) return;
    let effect = await createBenefit(plan, plan.bearer);
    if (effect) await replacePrevious(plan.bearer, effect);
}

registerItemMacros({
    identifier: "mmmUncommonPaintedVioletStone",
    name: "Painted Violet Stone",
    midi: {
        item: stoneActivities({targetFor: willingTarget, share: shareProtection})
    }
});
