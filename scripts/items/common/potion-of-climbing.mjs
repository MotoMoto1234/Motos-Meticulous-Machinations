import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    await context.workflow.actor.rollSkill({skill: "ath", ability: "str", rolls: [{options: {advantage: true}}]});
    return true;
}

registerItemMacros({
    identifier: "mmmCommonPotionOfClimbing",
    name: "Potion of Climbing",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmPotionOfClimbingAction",
    name: "Potion of Climbing",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});
