import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
let moduleId = "motos-meticulous-machinations";
let placed = new WeakSet();
let applying = new Set();

export async function placeThrownArea(workflow, route, anchor) {
    if (workflow.aborted || placed.has(workflow)) return;
    let template = workflow.template;
    let scene = anchor?.document.parent ?? template?.parent;
    if (!scene) return;
    placed.add(workflow);
    let {effectUtils, genericUtils, itemUtils, regionUtils} = chrisPremades.utils;
    let duration = await new Roll("1d4").evaluate();
    let parent = await effectUtils.createEffect(workflow.actor, {name: workflow.item.name, img: workflow.item.img,
        origin: workflow.item.uuid, duration: {seconds: duration.total * 6, rounds: duration.total}});
    if (!parent) return;
    try {
        let data = foundry.utils.deepClone(workflow.item.flags[moduleId].exposure);
        let [feature] = await itemUtils.createItems(workflow.actor, [data], {parentEntity: parent});
        if (!feature) throw new Error("Could not create the area's exposure activity.");
        let radius = canvas.dimensions.size / canvas.dimensions.distance * sceneFeet(scene, 20);
        let shape = anchor ? {type: "ellipse", x: anchor.center.x, y: anchor.center.y, radiusX: radius, radiusY: radius}
            : regionUtils.templateToRegionShape(template);
        let elevation = anchor?.document.elevation ?? template?.elevation ?? 0;
        let height = sceneFeet(scene, 20);
        let [region] = await regionUtils.createRegions([{name: workflow.item.name, shapes: [shape],
            elevation: {bottom: elevation - height, top: elevation + height}, color: "#8f94c6",
            flags: {"chris-premades": {macros: {region: [route]}, castData: {castLevel: 5, saveDC: Number(Object.values(data.system.activities)[0].save.dc.formula)}},
                [moduleId]: {exposure: feature.uuid, anchor: anchor?.document.uuid, height}}}], scene, {parentEntity: parent});
        if (!region) throw new Error("Could not place the exposure region.");
        if (template && scene.templates.has(template.id)) await genericUtils.remove(template);
        await duration.toMessage({speaker: ChatMessage.getSpeaker({actor: workflow.actor}), flavor: workflow.item.name + " · rounds"});
    } catch (error) {
        await genericUtils.remove(parent);
        throw error;
    }
}

export async function resolveExposure(trigger, {ownTurnOnly = false, firstEntry = false, pass} = {}) {
    let region = trigger.entity, token = trigger.token;
    if (!token?.actor || !region.parent?.regions.has(region.id)) return;
    let combat = game.combat;
    if (ownTurnOnly && combat?.started && combat.combatant?.token?.uuid !== token.document.uuid) return;
    let turn = combat?.started ? [combat.id, combat.round, combat.turn].join(".") : undefined;
    let key = region.uuid + "/" + token.document.uuid;
    let field = "flags." + moduleId + ".exposures." + token.document.id + (pass === "turnStart" ? ".start" : ".entry");
    let track = turn && (firstEntry || pass === "turnStart");
    if (applying.has(key) || (track && foundry.utils.getProperty(region, field) === turn)) return;
    applying.add(key);
    try {
        let feature = await fromUuid(region.flags[moduleId].exposure);
        if (!feature?.actor) return;
        if (track) await chrisPremades.utils.genericUtils.update(region, {[field]: turn});
        await chrisPremades.utils.workflowUtils.completeActivityUse(feature.system.activities.contents[0],
            {consume: false, midiOptions: {targetUuids: [token.document.uuid], workflowOptions: {targetConfirmation: "none", allowIncapacitated: true}}}, {configure: false});
    } finally { applying.delete(key); }
}
