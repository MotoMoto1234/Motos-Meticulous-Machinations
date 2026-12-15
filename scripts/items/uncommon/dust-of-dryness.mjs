import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=e2c636f045d744196ea5";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";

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
