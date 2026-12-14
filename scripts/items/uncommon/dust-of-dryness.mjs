import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=24370fded662eafe645f";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";

let formed = new WeakSet();

async function formPellet({workflow}) {
    if (workflow.aborted || workflow.activity.name !== "Form Water Pellet" || formed.has(workflow)) return;
    formed.add(workflow);
    let pellet = foundry.utils.deepClone(workflow.item.flags[moduleId].waterPellet);
    await chrisPremades.utils.itemUtils.createItems(workflow.actor, [pellet]);
}

registerItemMacros({
    identifier: "mmmUncommonDustOfDryness",
    name: "Dust of Dryness",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock},
        {pass: "rollFinished", priority: 50, macro: formPellet}
    ]}
});
