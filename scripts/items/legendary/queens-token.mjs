import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {change, createItemEffect, findItemEffect, remove} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function oakTree({workflow}) {
    if (workflow.aborted || workflow.activity.type !== "utility") return;
    if (workflow.activity.name === "Wish to Restore an Oak") {
        let tree = findItemEffect(workflow.targets.first()?.actor, "oakTree");
        if (tree) await remove(tree);
        return;
    }
    let movement = Object.keys(CONFIG.DND5E.movementTypes).map((k) =>
        change("system.attributes.movement." + k, 0)
    );
    await createItemEffect(workflow.actor, workflow.item, {
        name: "Queen’s Token — Oak Tree", flags: {oakTree: true}, changes: movement
    });
}

Hooks.on("dnd5e.preUseActivity", ({actor}) => {
    if (!findItemEffect(actor, "oakTree")) return;
    warn("This form prevents that activity.");
    return false;
});

registerItemMacros({
    identifier: "mmmLegendaryQueensToken",
    name: "Queen's Token",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: oakTree}
        ]
    }
});
