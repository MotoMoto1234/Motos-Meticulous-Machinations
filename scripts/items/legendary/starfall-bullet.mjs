import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {createItemEffect, state, remove} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";

let fired = new WeakSet();

async function endCrater({trigger: {entity}}) {
    let scene = await fromUuid(state(entity).craterScene);
    if (scene) await clearCraters(scene, flags => flags.crater === entity.uuid);
}

async function starCrater(workflow, target) {
    if (fired.has(workflow)) return;
    fired.add(workflow);
    let scene = target.document.parent,
        {x, y} = target.center;
    let parent = await createItemEffect(workflow.actor, workflow.item, {
        name: "Starfall Crater", seconds: 60,
        flags: {craterScene: scene.uuid},
        macros: {effect: ["mmmStarfallCrater"]}
    });
    let flags = {[moduleId]: {crater: parent.uuid, craterEnd: game.time.worldTime + 60}};
    try {
        await chrisPremades.utils.genericUtils.createEmbeddedDocuments(scene, "Region", [
            {
                name: "Starfall Crater",
                color: "#ffb347",
                flags,
                visibility: CONST.REGION_VISIBILITY.ALWAYS,
                shapes: [{type: "circle", x, y, radius: (sceneFeet(scene, 15) * scene.grid.size) / scene.grid.distance}],
                behaviors: [{name: "Difficult Terrain", type: "dnd5e.difficultTerrain"}]
            }
        ]);
        await chrisPremades.utils.genericUtils.createEmbeddedDocuments(scene, "AmbientLight", [
            {
                x,
                y,
                flags,
                config: {
                    bright: sceneFeet(scene, 15),
                    dim: sceneFeet(scene, 30),
                    color: "#ffd27a",
                    alpha: 0.5,
                    animation: {type: "starlight", speed: 3, intensity: 3}
                }
            }
        ]);
    } catch (error) {
        await remove(parent);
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

registerItemMacros({
    identifier: "mmmStarfallCrater",
    name: "Starfall Crater",
    effect: [{pass: "deleted", priority: 50, macro: endCrater}]
});

Hooks.on("updateWorldTime", async time => {
    if (!game.users.activeGM?.isSelf) return;
    for (let scene of game.scenes) {
        await clearCraters(scene, flags => flags.craterEnd <= time && !fromUuidSync(flags.crater, {strict: false}));
    }
});

export async function starfallBullet({args, macroItem, workflow}) {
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
    let creature = t => t.actor && t.actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(t.actor) !== "object";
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
        for (let token of MidiQOL.findNearby(null, target, sceneFeet(canvas.scene, 15), {includeIncapacitated: true})) {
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
