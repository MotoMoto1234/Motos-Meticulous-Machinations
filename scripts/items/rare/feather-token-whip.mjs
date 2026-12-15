import {sceneFeet, feetLabel, convertDistance} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let mod = "motos-meticulous-machinations";
let plans = new WeakMap();
function feet(a, b) {
    let scene = canvas.scene;
    return convertDistance(scene.grid.measurePath([a, b]).distance, scene.grid.units, "ft");
}
async function aim(token, center, range, label) {
    let point = await chrisPremades.utils.crosshairUtils.aimCrosshair({token, centerpoint: center, trackDistance: false, crosshairsConfig: {label, size: 1}});
    if (!point || point.cancelled || feet(center, point) > range) return;
    return {x: point.x, y: point.y};
}
async function place({workflow}) {
    if (!workflow.token) return true;
    let point = await aim(workflow.token, workflow.token.center, 10, "Place the floating whip within " + feetLabel(10));
    if (!point) return true;
    plans.set(workflow, point);
}
async function deploy({workflow}) {
    let point = plans.get(workflow); plans.delete(workflow);
    if (!point || workflow.aborted) return;
    let {effectUtils, genericUtils, itemUtils} = chrisPremades.utils;
    let effect = await effectUtils.createEffect(workflow.actor, {name: "Floating Whip", img: workflow.item.img, origin: workflow.item.uuid,
        duration: {seconds: 3600}, flags: {"chris-premades": {macros: {effect: ["mmmFloatingWhipDuration"]}}}});
    if (!effect) return;
    try {
        let [marker] = await genericUtils.createEmbeddedDocuments(workflow.token.document.parent, "MeasuredTemplate", [{
            t: "circle", ...point, distance: sceneFeet(canvas.scene, 1), direction: 0, user: game.user.id, fillColor: "#b09252", borderColor: "#745b33"
        }]);
        if (!marker) throw new Error("Could not place the floating whip.");
        await effectUtils.addDependent(effect, [marker]);
        let feature = foundry.utils.deepClone(workflow.item.flags[mod].whip);
        feature.flags[mod] = {whipMarker: marker.uuid, grantEffect: effect.uuid};
        await itemUtils.createItems(workflow.actor, [feature], {parentEntity: effect});
    } catch (error) {
        await genericUtils.remove(effect);
        throw error;
    }
}
async function direct({workflow}) {
    let state = workflow.item.flags[mod];
    let effect = await fromUuid(state.grantEffect);
    if (!effect?.active) return true;
    if (workflow.activity.type !== "attack") {
        await chrisPremades.utils.genericUtils.remove(effect);
        return true;
    }
    let marker = await fromUuid(state.whipMarker), target = workflow.targets.first();
    if (!workflow.token || !target || workflow.targets.size !== 1 || marker?.parent !== workflow.token.document.parent) return true;
    let point = await aim(workflow.token, {x: marker.x, y: marker.y}, 20, "Direct the whip up to " + feetLabel(20) + " or leave it in place");
    if (!point) return true;
    let nearest = {x: Math.max(target.x, Math.min(point.x, target.x + target.w)), y: Math.max(target.y, Math.min(point.y, target.y + target.h))};
    if (feet(point, nearest) > 10) { ui.notifications.warn(`Choose a creature within ${feetLabel(10)} of the whip’s destination.`); return true; }
    plans.set(workflow, {marker, point});
}
async function move({workflow}) {
    let plan = plans.get(workflow); plans.delete(workflow);
    if (plan && !workflow.aborted) await chrisPremades.utils.genericUtils.update(plan.marker, plan.point);
}
async function dismiss({trigger}) {
    let effect = trigger.entity;
    if (["dead", "incapacitated", "unconscious", "stunned", "paralyzed", "petrified"].some(s => effect.parent.statuses.has(s))) await chrisPremades.utils.genericUtils.remove(effect);
}
registerItemMacros({identifier: "mmmRareFeatherWhip", name: "Quaal's Feather Token (Whip)", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: place}, {pass: "rollFinished", priority: 50, macro: deploy}
]}});
registerItemMacros({identifier: "mmmFloatingWhipCommands", name: "Floating Whip", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: direct}, {pass: "preambleComplete", priority: 50, macro: move}
]}});
registerItemMacros({identifier: "mmmFloatingWhipDuration", name: "Floating Whip", effect: [{pass: "actorCreated", priority: 50, macro: dismiss}]});
