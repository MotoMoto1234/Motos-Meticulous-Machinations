import {completed, effect, moduleId, state, utils} from "../../legendary-consumables.mjs";

let fired = new WeakSet();

async function endStar(marker, options) {
    if (state(marker).craterScene) {
        let scene = await fromUuid(state(marker).craterScene);
        if (scene) await clearCraters(scene, (f) => f.crater === marker.uuid);
    }
}

async function starCrater(workflow, target) {
    if (completed.has(workflow)) return;
    completed.add(workflow);
    let scene = target.document.parent,
        {x, y} = target.center;
    let parent = await effect(workflow.actor, workflow.item, "Starfall Crater", 60, {craterScene: scene.uuid});
    let flags = {[moduleId]: {crater: parent.uuid, craterEnd: game.time.worldTime + 60}};
    try {
        await utils().genericUtils.createEmbeddedDocuments(scene, "Region", [
            {
                name: "Starfall Crater",
                color: "#ffb347",
                flags,
                visibility: CONST.REGION_VISIBILITY.ALWAYS,
                shapes: [{type: "circle", x, y, radius: (15 * scene.grid.size) / scene.grid.distance}],
                behaviors: [{name: "Difficult Terrain", type: "dnd5e.difficultTerrain"}]
            }
        ]);
        await utils().genericUtils.createEmbeddedDocuments(scene, "AmbientLight", [
            {
                x,
                y,
                flags,
                config: {
                    bright: 15,
                    dim: 30,
                    color: "#ffd27a",
                    alpha: 0.5,
                    animation: {type: "starlight", speed: 3, intensity: 3}
                }
            }
        ]);
    } catch (error) {
        await utils().genericUtils.remove(parent);
        throw error;
    }
}

async function clearCraters(scene, match) {
    for (let [collection, type] of [
        [scene.regions, "Region"],
        [scene.lights, "AmbientLight"]
    ]) {
        let ids = collection.filter((d) => d.flags[moduleId]?.crater && match(d.flags[moduleId])).map((d) => d.id);
        if (ids.length) await scene.deleteEmbeddedDocuments(type, ids);
    }
}

export {clearCraters, endStar, starCrater};

export async function starfallBullet(args, macroItem, workflow) {
    let IMPACT = "StarfallImpact00",
        BURST = "StarfallBurst000",
        CRATER = "StarfallCrater00";
    if (args[0]?.tag !== "OnUse" || workflow.aborted) return;
    let pass = args[0].macroPass;
    let auto = {
        targetConfirmation: "none",
        autoRollAttack: true,
        autoFastAttack: true,
        autoRollDamage: "always",
        autoFastDamage: true
    };
    let use = (activity, targetUuids) =>
        MidiQOL.completeActivityUse(
            activity,
            {consume: false, midiOptions: {ignoreUserTargets: true, targetUuids, workflowOptions: auto}},
            {configure: false},
            {}
        );

    if (workflow?.item?.id === macroItem?.id && !workflow?.ammunition) {
        if (pass !== "postActiveEffects" || workflow.activity?.id !== CRATER) return;
        let target = workflow.targets?.first();
        if (target)
            await starCrater(workflow, target);
        return;
    }

    if (workflow?.ammunition?.id !== macroItem?.id) return;
    if (!workflow.activity?.attack || fired.has(workflow)) return;
    let creature = t => t.actor && t.actor.type !== "vehicle" && utils().actorUtils.typeOrRace(t.actor) !== "object";
    let hits = [...new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])])].filter(creature);
    let bullet = workflow.ammunition;
    let nativeImpact = !workflow.otherActivity && workflow.activity.ammunitionActivity?.id === IMPACT &&
        workflow.activity.ammunitionActivity.item.uuid === bullet.uuid;
    if (pass === "preDamageRoll") {
        if (nativeImpact) workflow.otherDamageMatches = new Set(hits);
        return;
    }
    if (pass !== "postActiveEffects" || !hits.length) return;
    fired.add(workflow);
    if (!nativeImpact || !workflow.otherDamageRolls?.length)
        await use(bullet.system.activities.get(IMPACT), hits.map(t => t.document.uuid));
    let nearby = new Set();
    for (let target of hits) {
        for (let token of MidiQOL.findNearby(null, target, 15, {includeIncapacitated: true})) {
            if (token.document.uuid !== target.document.uuid && creature(token)) nearby.add(token.document.uuid);
        }
    }
    if (nearby.size) await use(bullet.system.activities.get(BURST), [...nearby]);
    let crater = bullet.system.activities.get(CRATER);
    for (let target of hits) {
        await MidiQOL.completeActivityUse(crater, {consume: false, midiOptions: {
            checkGMstatus: true, targetUuids: [target.document.uuid], ignoreUserTargets: true, workflowOptions: auto
        }}, {configure: false});
    }
}
