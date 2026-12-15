import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {labels, pick} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";

function prepareBerry(context) {
    if (context.workflow.activity.name === "Eat Cooked Berry") return prepareIntake(context);
}
async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let options = {rolls: [{options: {advantage: true}}]};
    if (workflow.activity.id === "8110d9408126aebe") await workflow.actor.rollToolCheck({...options, tool: "cook"});
    else {
        let ability = await pick(workflow, "Which ability does the smell or taste check use?", [["Intelligence", "int"], ["Wisdom", "wis"]]);
        if (!ability) return true;
        let skill = await pick(workflow, "Which skill applies?", [["Ability only", "ability"], ...labels(CONFIG.DND5E.skills)]);
        if (skill === "ability") await workflow.actor.rollAbilityCheck({...options, ability});
        else if (skill) await workflow.actor.rollSkill({...options, skill, ability});
    }
    return true;
}

registerItemMacros({
    identifier: "mmmCommonMerryBerry",
    name: "Merry Berry",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareBerry},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmMerryBerryAction",
    name: "Merry Berry",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});
