import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let target = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !target || target === workflow.actor) return warn("Select the creature you grappled.");
    if (workflow.activity.activation.type === "bonus" && !target.statuses.has("grappled"))
        return warn("The creature must still be grappled by you.");
}

registerItemMacros({
    identifier: "mmmCommonPrickleskin",
    name: "Prickleskin",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmPrickleskinAction",
    name: "Prickleskin",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});
