import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {pick, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

let weapons = new WeakMap();
let pending = new WeakSet();
let offered = new WeakMap();

async function chooseWeapon({workflow}) {
    if (workflow.aborted) return true;
    let choices = workflow.actor.items.filter(item => item.type === "weapon" &&
        ["simpleM", "martialM"].includes(item.system.type.value));
    if (!choices.length) return warn("There is no melee weapon to coat.");
    let id = await pick(workflow, "Choose a melee weapon to coat.", choices.map(item => [item.name, item.id]));
    if (!choices.some(item => item.id === id) || !workflow.actor.items.has(id)) return true;
    weapons.set(workflow, id);
}

async function coatWeapon({workflow}) {
    let id = weapons.get(workflow);
    weapons.delete(workflow);
    let weapon = workflow.actor.items.get(id);
    if (workflow.aborted || !weapon) return;
    let effect = workflow.item.effects.contents[0].toObject();
    delete effect._id;
    effect.name += " (" + weapon.name + ")";
    let existing = workflow.actor.effects.find(entry => entry.flags[moduleId]?.weaponId === id &&
        entry.flags["chris-premades"]?.macros?.midi?.actor?.includes("mmmDancingJuiceCoating"));
    if (existing) {
        await chrisPremades.utils.genericUtils.update(existing, {
            disabled: false, origin: workflow.item.uuid,
            duration: {seconds: 3600, startTime: game.time.worldTime, startRound: null, startTurn: null}
        });
        return;
    }
    effect.origin = workflow.item.uuid;
    effect.flags[moduleId].weaponId = id;
    await chrisPremades.utils.effectUtils.createEffect(workflow.actor, effect);
}

async function offerSave({trigger, workflow}) {
    let coating = trigger.entity;
    let data = coating.flags[moduleId];
    if (workflow.aborted || !coating.active || workflow.item.id !== data.weaponId || !workflow.hitTargets?.size ||
        !chrisPremades.utils.workflowUtils.isAttackType(workflow, "attack") || pending.has(coating)) return;
    let seen = offered.get(workflow) ?? new Set();
    if (seen.has(coating.uuid)) return;
    seen.add(coating.uuid);
    offered.set(workflow, seen);
    pending.add(coating);
    try {
        let victims = [...workflow.hitTargets].filter(token => token.actor);
        let choice = await pick(workflow, "Trigger Dancing Juice on this hit?", [
            ...victims.map(token => [token.name, token.id]), ["Keep the coating", "keep"]
        ]);
        let victim = victims.find(token => token.id === choice);
        if (!victim || workflow.aborted || !coating.active || !workflow.actor.effects.has(coating.id)) return;
        let feature = foundry.utils.deepClone(data.saveFeature);
        feature.flags[moduleId] = {coating: coating.uuid, victim: victim.document.uuid};
        await chrisPremades.utils.workflowUtils.syntheticItemDataRoll(feature, workflow.actor, [victim]);
    } finally {
        pending.delete(coating);
    }
}

let resolvedSaves = new WeakSet();

async function finishSave({workflow}) {
    if (workflow.aborted || resolvedSaves.has(workflow)) return;
    let {coating: uuid, victim: targetUuid} = workflow.item.flags[moduleId];
    let victim = [...workflow.failedSaves ?? []].find(token => token.document.uuid === targetUuid);
    if (!victim || !workflow.saveDisplayData?.some(entry =>
        entry.target?.id === victim.id && Number.isFinite(Number.parseFloat(entry.rollTotal))
    )) return;
    resolvedSaves.add(workflow);
    let coating = await fromUuid(uuid);
    if (!coating?.active || coating.parent.uuid !== workflow.actor.uuid) return;
    let stopped = foundry.utils.deepClone(coating.flags[moduleId].movementEffect);
    stopped.origin = coating.origin;
    let combat = game.combat;
    stopped.duration = victim.inCombat && combat?.started
        ? {startRound: combat.round, startTurn: combat.turn}
        : {seconds: 6};
    await chrisPremades.utils.effectUtils.createEffect(victim.actor, stopped);
    await chrisPremades.utils.genericUtils.remove(coating);
}

registerItemMacros({
    identifier: "mmmCommonDancingJuice",
    name: "Dancing Juice",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: chooseWeapon},
        {pass: "rollFinished", priority: 50, macro: coatWeapon}
    ]}
});

registerItemMacros({
    identifier: "mmmDancingJuiceCoating",
    name: "Dancing Juice",
    midi: {actor: [{pass: "rollFinished", priority: 100, macro: offerSave}]}
});

registerItemMacros({
    identifier: "mmmDancingJuiceSave",
    name: "Dancing Juice",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: finishSave}]}
});
