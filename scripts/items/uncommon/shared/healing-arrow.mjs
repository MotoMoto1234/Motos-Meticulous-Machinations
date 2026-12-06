import {registerPostAttackWrapper} from "../../../shared-roll-wrappers.mjs";
import {buttons, promptSession} from "../../../prompts.mjs";

let moduleId = "motos-meticulous-machinations";
let marker = "healingAmmunition";
let attackMarker = "mmmHealingAmmunition";
let approvedEnemies = "mmmHealingAmmunitionEnemyTargets";
let resolvedShots = new WeakSet();
let priorWorkflowOptions = new WeakMap();
let quietOptions = {noOnUseMacro: true, noTargetOnUseMacro: true, noProvokeReaction: true};
let attackHooks = new Set(["midi-qol.hitsChecked", "midi-qol.AttackRollComplete", "midi-qol.postActiveEffects"]);
let postAttackStages = new Set([
    "midi-qol.postWaitForAttackRoll", "midi-qol.preAttackRollComplete", "midi-qol.postAttackRollComplete",
    "midi-qol.preRollFinished", "midi-qol.postRollFinished"
]);
let attackDurations = new Set(["isAttacked", "isHit", "isHitCritical", "isMissed", "1Reaction"]);
let healingActivities = new WeakMap();

function isHealingAmmo(item) {
    return item?.system?.type?.value === "ammo" && item.flags?.[moduleId]?.[marker] === true;
}

function isEnemy(workflow, target) {
    let disposition = workflow.token?.document?.disposition;
    let {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    return (disposition === FRIENDLY || disposition === HOSTILE) && target.document?.disposition === -disposition;
}

async function confirmHealingAmmoEnemies(healingRolls, workflow) {
    let enemies = [...(workflow.targets ?? [])].filter(target => isEnemy(workflow, target));
    if (!enemies.length) return true;

    let ids = enemies.map(target => target.document.uuid);
    let names = enemies.map(target => foundry.utils.escapeHTML(target.name)).join(", ");
    let valid = () => !workflow.aborted && enemies.every(target => workflow.targets.has(target) && isEnemy(workflow, target)) &&
        [...workflow.targets].every(target => !isEnemy(workflow, target) || ids.includes(target.document.uuid));
    let session = promptSession(workflow.actor, valid);
    session.userId = game.user.id;
    let answer = await buttons(session, "Healing Ammunition Aimed at an Enemy",
        `<section style="padding:14px 16px;border:2px solid #e5ac54;border-radius:10px;background:#39251b;color:#fff2d5;line-height:1.45;overflow-wrap:anywhere">
            <strong style="display:block;color:#ffd88b;margin-bottom:5px">This shot can heal an enemy.</strong>
            <p style="margin:0">A hit will restore HP to <strong>${names}</strong>. Cancel to choose different ammunition.</p>
        </section>`,
        [["Cancel Shot", "cancel"], ["Fire Healing Ammo Anyway", "confirm"]]);
    if (answer !== "confirm" || !valid()) return false;
    for (let roll of healingRolls) roll.options[approvedEnemies] = ids;
    return true;
}

export async function prepareHealingAmmoAttack(rolls, workflow) {
    if (!workflow) return true;
    let prior = priorWorkflowOptions.get(workflow);
    if (prior) {
        workflow.workflowOptions = {...workflow.workflowOptions, ...prior};
        priorWorkflowOptions.delete(workflow);
    }
    let healingRolls = rolls.filter(roll => roll.options[attackMarker]);
    if (!healingRolls.length) return true;
    if (!await confirmHealingAmmoEnemies(healingRolls, workflow)) return false;
    let options = workflow.workflowOptions;
    priorWorkflowOptions.set(workflow, Object.fromEntries(Object.keys(quietOptions).map(key => [key, options?.[key]])));
    workflow.workflowOptions = {...options, ...quietOptions};
    return true;
}

export function isHealingShot(workflow) {
    let options = workflow?.attackRoll?.options;
    if (!options?.ammunition) return false;
    if (options[attackMarker] === options.ammunition) return true;
    let ammo = workflow.ammunition;
    return ammo?.id === options.ammunition && isHealingAmmo(ammo);
}

function configureAttack(rolls, {subject, workflow}) {
    if (!workflow || workflow.aborted || !subject?.attack || !rolls.length) return;
    let disposition = workflow.token?.document?.disposition;
    let {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    let alliedTargets = (disposition === FRIENDLY || disposition === HOSTILE) &&
        workflow.targets?.size && [...workflow.targets].every(target =>
            target.actor && target.actor.uuid !== workflow.actor.uuid && target.document?.disposition === disposition);
    for (let roll of rolls) {
        let id = roll.options.ammunition;
        if (!id || !roll.validD20Roll) continue;
        let ammo = subject.actor?.items.get(id);
        if (!isHealingAmmo(ammo)) continue;
        roll.options[attackMarker] = id;
        let healId = ammo.flags["chris-premades"]?.activityIdentifiers?.healingAmmunition;
        let source = ammo.system.quantity === 1 && ammo.system.uses.autoDestroy ? ammo.clone({}, {keepId: true}) : ammo;
        healingActivities.set(workflow, source.system.activities.get(healId));
        if (!alliedTargets) continue;

        let {ADVANTAGE, DISADVANTAGE, NORMAL} = CONFIG.Dice.D20Roll.ADV_MODE;
        let tracker = workflow.attackRollModifierTracker;
        let disadvantage = roll.options.advantageMode === DISADVANTAGE ||
            (roll.options.advantageMode === NORMAL && (tracker?.hasDisadvantage || roll.options.disadvantage));
        tracker?.advantage.add("machinations.healingAmmunition", ammo.name);
        roll.options.advantageMode = disadvantage ? NORMAL : ADVANTAGE;
        roll.configureModifiers();
    }
}

async function resolveHealing(workflow) {
    if (!isHealingShot(workflow) || workflow.aborted || workflow.isFumble || resolvedShots.has(workflow)) return;
    let allowedEnemies = workflow.attackRoll.options[approvedEnemies] ?? [];
    let targets = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])].filter(token =>
        token.actor?.system.attributes?.hp && token.actor.uuid !== workflow.actor.uuid &&
        !["group", "vehicle"].includes(token.actor.type) && !token.actor.statuses.has("dead") &&
        (!isEnemy(workflow, token) || allowedEnemies.includes(token.document.uuid))));
    if (!targets.size) return;
    resolvedShots.add(workflow);
    try {
        let activity = healingActivities.get(workflow);
        if (!activity) throw new Error("Healing Ammunition is missing its Heal on Hit activity.");
        await MidiQOL.completeActivityUse(activity, {
            consume: false,
            midiOptions: {ignoreUserTargets: true, targetUuids: [...targets].map(t => t.document.uuid),
                workflowOptions: {...quietOptions, targetConfirmation: "none", autoRollDamage: "always", autoFastDamage: true}}
        }, {configure: false});
    } catch (error) {
        console.error("Machinations Healing Ammunition", error);
        ui.notifications.warn("Healing Ammunition could not apply its healing. Resolve the healing from the attack manually.");
    }
}

async function cleanHealingShot(workflow) {
    if (!isHealingShot(workflow)) return;
    let activity = workflow.activity;
    let linked = activity?.midiProperties?.triggeredActivityId;
    if (linked && linked !== "none") {
        workflow.activity = activity.clone({"midiProperties.triggeredActivityId": "none"}, {keepId: true});
    }
    // CPR normally clears these temporary documents in the attack's roll-finished pass.
    for (let uuid of workflow["chris-premades"]?.removeEntityUuids ?? []) {
        let document = await fromUuid(uuid);
        if (document) await chrisPremades.utils.genericUtils.remove(document);
    }
    if (workflow.itemCardUuid) {
        await MidiQOL.Workflow.removeItemCardButtons(workflow.itemCardUuid, {removeAllButtons: true});
    }
}

let registered = false;
export function registerHealingAmmunition() {
    if (registered) return;
    Hooks.on("dnd5e.postAttackRollConfiguration", configureAttack);
    Hooks.on("midi-qol.preDamageRollStarted", workflow => {
        if (isHealingShot(workflow)) return false;
    });
    Hooks.on("midi-qol.preCleanup", cleanHealingShot);
    registerPostAttackWrapper("healingAmmunition", function (wrapped, ...args) {
        // Finish the shot without walking the weapon's damage, save, or effects stages.
        return isHealingShot(this) && !this.aborted ? this.WorkflowState_RollFinished : wrapped(...args);
    });
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.callCancellableHooks", function (wrapped, hook) {
        // Midi dispatches CPR's premades hooks from these same state transitions.
        if (postAttackStages.has(hook) && isHealingShot(this)) return true;
        return wrapped(hook);
    }, "MIXED");
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.callMidiHooks", async function (wrapped, ...hooks) {
        if (!isHealingShot(this)) return wrapped(...hooks);
        for (let hook of hooks) {
            if (hook === "midi-qol.RollComplete") await resolveHealing(this);
            else if (!attackHooks.has(hook)) await wrapped(hook);
        }
    }, "MIXED");
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.triggerTargetMacros", function (wrapped, ...args) {
        // checkHits calls target macros directly, outside the workflow's macro settings.
        return isHealingShot(this) ? {} : wrapped(...args);
    }, "MIXED");
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.expireTargetEffects", function (wrapped, durations) {
        if (!isHealingShot(this)) return wrapped(durations);
        let remaining = durations.filter(duration => !attackDurations.has(duration));
        if (remaining.length) return wrapped(remaining);
    }, "MIXED");
    registered = true;
}
