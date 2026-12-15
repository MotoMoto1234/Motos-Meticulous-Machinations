import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {labels, pick} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";

async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let selection = await pick(workflow, "Which Charisma check uses a 10?", [["Charisma", "cha"], ...labels(CONFIG.DND5E.skills).filter(([, key]) => CONFIG.DND5E.skills[key].ability === "cha")]);
    if (!selection || await checkGrantedAction(context)) return true;
    let config = {ability: "cha", rolls: [{options: {minimum: 10, maximum: 10}}]};
    let rolls = selection === "cha" ? await workflow.actor.rollAbilityCheck(config) : await workflow.actor.rollSkill({...config, skill: selection});
    if (rolls?.length) await chrisPremades.utils.genericUtils.remove(workflow.item);
    return true;
}

registerItemMacros({
    identifier: "mmmCommonShiftersShine",
    name: "Shifter's Shine (Common)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmShiftersShineCommonAction",
    name: "Shifter's Shine (Common)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});
