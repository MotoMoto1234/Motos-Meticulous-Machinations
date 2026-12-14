import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {checkGrantedAction, endGrantedAction, grantConsumableAction, moduleId} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";

async function grant({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    await grantConsumableAction(actor, workflow.item, foundry.utils.deepClone(workflow.item.flags[moduleId].blade));
}

function submerge(context) {
    if (context.workflow.activity.type === "utility") return endGrantedAction(context);
}

registerItemMacros({
    identifier: "mmmCommonBottledTorch",
    name: "Bottled Torch",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grant}
    ]}
});

registerItemMacros({
    identifier: "mmmBottledTorchBlade",
    name: "Fiery Blade",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "rollFinished", priority: 50, macro: submerge}
    ]}
});
