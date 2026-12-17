import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let impacts = new WeakMap();

function locateComet({workflow}) {
    let template = workflow.template;
    if (workflow.activity.type === "save" && template && !impacts.has(workflow))
        impacts.set(workflow, {scene: template.parent, x: template.x, y: template.y});
}

async function cometCrater({workflow}) {
    if (workflow.aborted || workflow.activity.type !== "save") return;
    if (!impacts.has(workflow)) locateComet({workflow});
    let impact = impacts.get(workflow);
    if (!impact) return;
    impacts.set(workflow, null);
    let {scene, x, y} = impact;
    await chrisPremades.utils.genericUtils.createEmbeddedDocuments(scene, "Region", [
        {
            name: "Comet Crater · 50 ft deep",
            color: "#806b60",
            shapes: [{type: "circle", x, y, radius: (sceneFeet(scene, 500) * scene.grid.size) / scene.grid.distance}]
        }
    ]);
}

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTheComet",
    name: "Scroll of the Comet",
    midi: {
        item: [
            {pass: "preambleComplete", priority: 50, macro: locateComet},
            {pass: "rollFinished", priority: 50, macro: cometCrater}
        ]
    }
});
