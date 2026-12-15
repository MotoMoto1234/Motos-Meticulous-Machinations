import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {placeThrownArea, resolveExposure} from "../shared/thrown-area.mjs?mmm=809d70322e7e450942f5";

function check({workflow}) {
    if (workflow.targets.size === 1 && workflow.targets.first().document) return;
    ui.notifications.warn("Choose the creature or object token from which the blizzard emanates.");
    return true;
}

registerItemMacros({identifier: "mmmRareBlizzardSphere", name: "Blizzard Sphere", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: check},
    {pass: "rollFinished", priority: 50, macro: ({workflow}) => placeThrownArea(workflow, "mmmBlizzardRegion", workflow.targets.first())}
]}});
registerItemMacros({identifier: "mmmBlizzardRegion", name: "Blizzard Sphere",
    region: ["turnStart", "enter", "passedThrough"].map(pass => ({pass, priority: 50, macro: ({trigger}) => resolveExposure(trigger, {firstEntry: true, pass})}))});

Hooks.on("updateToken", async (doc, change) => {
    if (game.users.activeGM?.id !== game.user.id || !doc.object || !["x", "y", "elevation"].some(key => key in change)) return;
    for (let region of doc.parent.regions) {
        let state = region.flags["motos-meticulous-machinations"];
        if (state?.anchor !== doc.uuid) continue;
        let shape = region.toObject().shapes[0];
        await region.update({shapes: [{...shape, x: doc.object.center.x, y: doc.object.center.y}],
            elevation: {bottom: doc.elevation - state.height, top: doc.elevation + state.height}});
    }
});
