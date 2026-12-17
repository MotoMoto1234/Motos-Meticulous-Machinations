import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {dice} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {grantConsumableAction, moduleId} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

let resolved = new WeakSet();

async function lightBonfire({workflow}) {
    if (workflow.aborted || resolved.has(workflow)) return;
    resolved.add(workflow);
    let hours = await dice(workflow, "1d4", "Bonfire duration in hours");
    let feature = foundry.utils.deepClone(workflow.item.flags[moduleId].bonfireAction);
    await grantConsumableAction(workflow.actor, workflow.item, feature, {duration: {seconds: hours * 3600}});
}

registerItemMacros({
    identifier: "mmmCommonBonfireSeed",
    name: "Bonfire Seed",
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: lightBonfire}
    ]}
});
