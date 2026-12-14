let pending;
let mastery;

function selected(workflow) {
    return workflow.attackRoll && workflow.item?.type === "weapon" &&
        (workflow.attackRoll.options?.mastery ?? workflow.item.system.mastery) === "attrition";
}

function recordDamage(token, {workflow, damageItem}) {
    if (!selected(workflow) || workflow.aborted || !damageItem) return;
    let actor = token?.actor;
    if (!["character", "npc"].includes(actor?.type)) return;
    if (!workflow.hitTargets?.has(token) && !workflow.hitTargetsEC?.has(token)) return;
    let targets = pending.get(workflow);
    if (!targets) pending.set(workflow, targets = new Map());
    let target = targets.get(actor.uuid);
    if (!target) targets.set(actor.uuid, target = {actor, rows: new Set()});
    target.rows.add(damageItem);
}

async function reduceMaximum({actor, rows}, origin) {
    let damage = 0;
    for (let row of rows) {
        damage += Math.max(0, row.hpDamage) + Math.max(0, row.tempDamage);
    }
    let reduction = Math.floor(damage / 2);
    if (!Number.isFinite(reduction) || !reduction) return;
    if (actor.appliedEffects.some(effect => effect.active && effect.flags["motos-meticulous-machinations"]?.lifeProtection)) return;

    let {effectUtils, genericUtils} = chrisPremades.utils;
    let effect = await effectUtils.createEffect(actor, {
        name: mastery.label, img: "icons/svg/downgrade.svg", origin,
        changes: [{key: "system.attributes.hp.tempmax", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: -reduction, priority: 20}],
        flags: {dae: {showIcon: true, stackable: "multi", specialDuration: ["longRest"]}}
    }, {identifier: "attritionMastery"});
    if (!effect?.changes.length || actor.system.attributes.hp.effectiveMax !== 0) return;
    if (actor._source.system.attributes.hp.value !== 0) await genericUtils.update(actor, {"system.attributes.hp.value": 0});
    await effectUtils.applyConditions(actor, ["dead"], {overlay: true});
}

async function finishAttack(workflow) {
    let targets = pending.get(workflow);
    if (!targets) return;
    pending.delete(workflow);
    if (workflow.aborted || !selected(workflow)) return;
    for (let target of targets.values()) {
        try {
            await reduceMaximum(target, workflow.item.uuid);
        } catch (error) {
            console.error("MMM could not apply Attrition", target.actor.uuid, error);
        }
    }
}

export function configureAttrition(enabled) {
    if (Boolean(pending) === enabled) return;
    let masteries = CONFIG.DND5E.weaponMasteries;
    if (enabled) {
        pending = new WeakMap();
        mastery = {label: game.i18n.localize("MMM.WeaponMastery.attrition")};
        masteries.attrition ??= mastery;
        Hooks.on("midi-qol.preTargetDamageApplication", recordDamage);
        Hooks.on("midi-qol.RollComplete", finishAttack);
    } else {
        Hooks.off("midi-qol.preTargetDamageApplication", recordDamage);
        Hooks.off("midi-qol.RollComplete", finishAttack);
        if (masteries.attrition === mastery) delete masteries.attrition;
        pending = undefined;
    }
}
