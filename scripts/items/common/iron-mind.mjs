import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {labels, pick} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";

async function manualSave(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let ability = await pick(workflow, "Which ability is the save against being charmed?", labels(CONFIG.DND5E.abilities));
    if (ability && !await checkGrantedAction(context))
        await workflow.actor.rollSavingThrow({ability, advantage: true, rolls: [{options: {advantage: true}}]});
    return true;
}

registerItemMacros({
    identifier: "mmmCommonIronMind",
    name: "Iron Mind",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmIronMindCharmSave",
    name: "Iron Mind",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: manualSave}
    ]}
});
