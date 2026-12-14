import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {labels, pick} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

async function manualSave(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let ability = await pick(workflow, "Which ability is the save against charm or stun?", labels(CONFIG.DND5E.abilities));
    if (ability && !await checkGrantedAction(context))
        await workflow.actor.rollSavingThrow({ability, advantage: true, rolls: [{options: {advantage: true}}]});
    return true;
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfPsionicFortitude",
    name: "Potion of Psionic Fortitude",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmPsionicFortitudeSave",
    name: "Potion of Psionic Fortitude",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: manualSave}
    ]}
});
