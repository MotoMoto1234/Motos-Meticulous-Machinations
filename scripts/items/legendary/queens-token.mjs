import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {active, change, effect, utils, warn} from "../../legendary-consumables.mjs";

async function oakTree(workflow) {
    if (workflow.activity.type !== "utility") return;
    if (workflow.activity.name === "Wish to Restore an Oak") {
        let tree = active(workflow.targets.first()?.actor, "oakTree");
        if (tree) await utils().genericUtils.remove(tree);
        return;
    }
    let movement = Object.keys(CONFIG.DND5E.movementTypes).map((k) =>
        change("system.attributes.movement." + k, 0)
    );
    await effect(workflow.actor, workflow.item, "Queen’s Token — Oak Tree", null, {oakTree: true}, movement);
}

export {oakTree};

export function restrictOakForm(actor) {
    if (active(actor, "oakTree")) {
        warn("This form prevents that activity.");
        return false;
    }
}

async function onOaktree({workflow}) {
    return await oakTree(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryQueensToken",
    name: "Queen's Token",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onOaktree}
        ]
    }
});
