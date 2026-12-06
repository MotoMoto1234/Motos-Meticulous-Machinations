import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {completed, utils} from "../../legendary-consumables.mjs";

let impacts = new WeakMap();

function locateComet(workflow) {
    let template = workflow.template;
    if (workflow.activity.type === "save" && template)
        impacts.set(workflow, {scene: template.parent, x: template.x, y: template.y});
}

async function cometCrater(workflow) {
    if (workflow.aborted || workflow.activity.type !== "save" || completed.has(workflow)) return;
    let impact = impacts.get(workflow);
    if (!impact && workflow.template) {
        locateComet(workflow);
        impact = impacts.get(workflow);
    }
    if (!impact) return;
    completed.add(workflow);
    let {scene, x, y} = impact;
    await utils().genericUtils.createEmbeddedDocuments(scene, "Region", [
        {
            name: "Comet Crater · 50 ft deep",
            color: "#806b60",
            shapes: [{type: "circle", x, y, radius: (500 * scene.grid.size) / scene.grid.distance}]
        }
    ]);
}

export {cometCrater, locateComet};

async function onLocatecomet({workflow}) {
    return await locateComet(workflow);
}

async function onCometcrater({workflow}) {
    return await cometCrater(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTheComet",
    name: "Scroll of the Comet",
    midi: {
        item: [
            {pass: "preambleComplete", priority: 50, macro: onLocatecomet},
            {pass: "rollFinished", priority: 50, macro: onCometcrater}
        ]
    }
});
