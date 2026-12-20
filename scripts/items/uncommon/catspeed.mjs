import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {checkGrantedAction, endGrantedAction, grantConsumableAction, moduleId} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

async function grant({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    await grantConsumableAction(actor, workflow.item, foundry.utils.deepClone(workflow.item.flags[moduleId].attacks));
}

registerItemMacros({
    identifier: "mmmUncommonCatspeed",
    name: "Catspeed",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grant}
    ]}
});

registerItemMacros({
    identifier: "mmmCatspeedAttacks",
    name: "Catspeed Attacks",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "rollFinished", priority: 50, macro: endGrantedAction}
    ]}
});
