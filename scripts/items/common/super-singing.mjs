import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    await context.workflow.actor.rollSkill({skill: "prf", ability: "cha", rolls: [{options: {advantage: true}}]});
    return true;
}

registerItemMacros({
    identifier: "mmmCommonSuperSinging",
    name: "Super Singing",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmSuperSingingAction",
    name: "Super Singing",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});
