import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    await context.workflow.actor.rollSkill({skill: "prf", ability: "cha", rolls: [{options: {advantage: true}}]});
    return true;
}

registerItemMacros({
    identifier: "mmmCommonParadisePlumage",
    name: "Paradise Plumage",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmParadisePlumageAction",
    name: "Paradise Plumage",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});
