import {itemBy, localToken, updateChanged} from "../../shared/permanent-companions.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {state, statePath, ownerId, escape, online, hp, isDead, living, distance, pair, panel, say, bindDefender, refreshBond, buildDefender, startRestoration, defenderRest} from "./steel-defender.mjs?mmm=2fbf96c57a942fd1079a";
import {arcaneJolt} from "./abilities.mjs?mmm=2fbf96c57a942fd1079a";

let currentTurnKey = () => game.combat?.started ? `${game.combat.uuid}:${game.combat.round}:${game.combat.turn}` : null;
let actionTypes = new Set(["action", "magic"]);
let dodgeEffect = actor => actor.effects.find(effect => effect.flags.world?.steelDefenderDodge);
let isDodge = item => item.flags["chris-premades"]?.info?.identifier === "persistentSteelDodge";

function smithTurn(smith) {
    return game.combat?.combatant?.actor?.uuid === smith.uuid;
}

async function guardCommand(activity, smith, token) {
    if (activity.id !== "steelCmdDef00001") return false;
    let {defender} = await pair(smith);
    if (!defender || !state(defender).built || !living(defender) ||
        !localToken(defender, token?.document.parent)) {
        ui.notifications.warn("Your linked Defender must be active on this scene to command it.");
        return true;
    }
    let turn = currentTurnKey();
    if (turn && (!smithTurn(smith) || state(defender).actedTurn === turn || state(defender).commandTurn === turn)) {
        ui.notifications.warn("Command the Defender during your turn before it takes its action.");
        return true;
    }
    return false;
}

async function commandDefender(smith, defender, token, item) {
    if (!state(defender).built || !living(defender)) return;
    let turn = currentTurnKey();
    if (turn && smithTurn(smith)) await updateChanged(defender, {[statePath("commandTurn")]: turn});
    await say(item, token, `<p><strong>${escape(defender.name)}</strong> can take an action during your turn.</p>`);
}

async function guardDefenderAction(activity, actor, token) {
    if (!actionTypes.has(activity.activation.type)) return false;
    let {smith, defender} = await pair(actor);
    if (!defender || !state(defender).built || !living(defender) ||
        (token && !token.document.actorLink)) {
        ui.notifications.warn("Bind and construct this Defender before using its actions.");
        return true;
    }
    if (MidiQOL.checkIncapacitated(defender, false)) {
        ui.notifications.warn("The Defender is incapacitated.");
        return true;
    }
    let turn = currentTurnKey();
    if (turn) {
        if (!smithTurn(smith) || state(defender).actedTurn === turn) {
            ui.notifications.warn("The Defender takes one action during the Artificer's turn.");
            return true;
        }
        if (!isDodge(activity.item) && !MidiQOL.checkIncapacitated(smith, false) && state(defender).commandTurn !== turn) {
            ui.notifications.warn("The Artificer must use Command Defender before this action.");
            return true;
        }
    }
    return false;
}

function canRepair(token, target, userId) {
    let creature = target.actor;
    let type = creature?.system.details?.type;
    let eligible = ["construct", "object"].includes(type?.value) || type?.custom?.toLowerCase() === "object" ||
        creature?.type === "vehicle";
    if (!eligible || isDead(creature) || (target.document.hidden && !game.users.get(userId)?.isGM)) return false;
    let feet = distance(token, target, true);
    return feet >= 0 && feet <= 5 && (token === target || chrisPremades.utils.tokenUtils.canSee(token, target));
}

async function planRepair(activity, actor, token, config) {
    if (activity.id !== "steelRepairAlly1") return false;
    if (await guardDefenderAction(activity, actor, token)) return true;
    if (!token) return true;
    let userId = ownerId(actor);
    if (!online(userId)) return true;
    let targeted = Array.from(config.midiOptions.targetsToUse ?? game.user.targets);
    let recipient = targeted.length === 1 && canRepair(token, targeted[0], userId) ? targeted[0] : null;
    if (!recipient) {
        let candidates = canvas.tokens.placeables.filter(target => target !== token && canRepair(token, target, userId));
        if (!candidates.length) {
            ui.notifications.warn("Repair needs a visible Construct or object token within 5 feet.");
            return true;
        }
        let selected = await chrisPremades.utils.dialogUtils.selectTargetDialog("Steel Defender Repair",
            panel("Choose the Repair Target", "<p>Choose a visible Construct or object within 5 feet. Repair spends one of the Defender's three daily uses.</p>"),
            candidates, {displayDistance: false, skipDeadAndUnconscious: false, userId});
        recipient = selected?.[0];
        if (!recipient || !canRepair(token, recipient, userId)) return true;
    }
    config.midiOptions.targetsToUse = new Set([recipient]);
    config.midiOptions.workflowOptions.targetConfirmation = "none";
    return false;
}

async function applyDodge(defender, item) {
    if (dodgeEffect(defender) || !living(defender) || MidiQOL.checkIncapacitated(defender, false) ||
        Number(defender.system.attributes.movement.walk) <= 0) return;
    await chrisPremades.utils.effectUtils.createEffect(defender, {
        name: "Dodge", img: item.img, origin: item.uuid,
        changes: [
            {key: "flags.midi-qol.grants.disadvantage.attack.all", mode: 0, value: "target.canSee", priority: 20},
            {key: "flags.midi-qol.advantage.save.dex", mode: 0, value: "1", priority: 20}
        ],
        duration: currentTurnKey() ? {} : {seconds: 6},
        flags: {world: {steelDefenderDodge: true}, dae: {specialDuration: ["combatEnd"]},
            "chris-premades": {specialDuration: ["zeroSpeed", "incapacitated"]}}
    }, {animate: false});
}

async function finishDefenderAction(workflow) {
    if (workflow.aborted || !actionTypes.has(workflow.activity.activation.type)) return;
    if (workflow.activity.attack && !workflow.attackRoll) return;
    if (workflow.activity.type === "heal" && !workflow.damageRolls?.length && !workflow.damageRoll) return;
    let turn = currentTurnKey();
    if (turn) await updateChanged(workflow.actor, {[statePath("actedTurn")]: turn});
    if (isDodge(workflow.item)) await applyDodge(workflow.actor, workflow.item);
}

async function resetDefenderTurn(smith, combatEnded = false) {
    let {defender} = await pair(smith);
    if (!defender) return;
    if (!combatEnded) {
        await refreshBond(smith, {sync: true, defender});
        if (!state(defender).built) return;
    }
    let dodge = dodgeEffect(defender);
    if (dodge) await chrisPremades.utils.genericUtils.remove(dodge);
    await updateChanged(defender, {[statePath("reactionCombat")]: null});
    await chrisPremades.utils.actorUtils.removeReactionUsed(defender, true);
}

async function endSmithTurn(smith, scene, round, turn) {
    let {defender} = await pair(smith);
    if (!defender || isDead(smith) || !state(defender).built || !living(defender) || !localToken(defender, scene)) return;
    let previous = `${game.combat?.uuid}:${round}:${turn}`;
    if (state(defender).actedTurn === previous) return;
    let dodge = itemBy(defender, "persistentSteelDodge");
    if (dodge) await applyDodge(defender, dodge);
}

let used = new WeakSet();

async function useSteelFeature({workflow}) {
    if (workflow.aborted || used.has(workflow)) return;
    used.add(workflow);
    let id = workflow.activity.id;
    let smith = workflow.actor;
    if (id === "steelBindDef0001") return bindDefender(smith);
    if (id === "steelRefresh0001") return refreshBond(smith, {sync: true, notify: true});
    let {defender} = await pair(smith);
    if (!defender) return ui.notifications.warn("Use Bind Permanent Defender first.");
    if (id === "steelBuildDef001") return buildDefender(smith, defender, workflow.token, workflow.item);
    if (id === "steelRestDef0001") return startRestoration(smith, defender, workflow.token, workflow.item);
    if (id === "steelCmdDef00001") return commandDefender(smith, defender, workflow.token, workflow.item);
}

function advanceRestoration({trigger}) {
    let smith = trigger.target;
    let pending = state(smith).pendingRestoration;
    if (pending?.at <= game.time.worldTime || isDead(smith)) return refreshBond(smith);
}

registerItemMacros({
    identifier: "mmmPersistentSteelDefender", name: "Steel Defender",
    combat: [
        {pass: "turnStart", priority: 50, macro: ({trigger}) => resetDefenderTurn(trigger.token.actor)},
        {pass: "turnEnd", priority: 50, macro: ({trigger}) => endSmithTurn(trigger.token.actor, trigger.token.document.parent, trigger.previousRound, trigger.previousTurn)},
        {pass: "combatEnd", priority: 50, macro: ({trigger}) => resetDefenderTurn(trigger.token.actor, true)},
        {pass: "combatStart", priority: 50, macro: ({trigger}) => refreshBond(trigger.token.actor, {sync: true})}
    ],
    time: [
        {pass: "timeUpdated", priority: 50, macro: advanceRestoration}
    ],
    rest: [
        {pass: "long", priority: 50, macro: ({actor}) => defenderRest(actor)}
    ],
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: useSteelFeature},
        {pass: "preTargeting", priority: 50, macro: ({activity, actor, token}) => guardCommand(activity, actor, token)}
    ], actor: [
        {pass: "targetRollFinished", priority: 50, macro: ({trigger}) => { if (isDead(trigger.token.actor)) return refreshBond(trigger.token.actor); }}
    ]}
});

registerItemMacros({
    identifier: "mmmPersistentSteelBond", name: "Steel Bond",
    midi: {actor: [
        {pass: "preTargeting", priority: 50, macro: ({activity, actor, token}) => guardDefenderAction(activity, actor, token)},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishDefenderAction(workflow)},
        {pass: "damageRollComplete", priority: 50, macro: ({workflow}) => arcaneJolt(workflow, true)},
        {pass: "attackRollComplete", priority: 50, macro: ({workflow}) => { if (!workflow.activity.hasDamage) return arcaneJolt(workflow, true); }},
        {pass: "targetRollFinished", priority: 50, macro: ({trigger}) => { if (hp(trigger.token.actor).value <= 0) return refreshBond(trigger.token.actor); }}
    ]}
});

registerItemMacros({
    identifier: "mmmPersistentSteelRepair", name: "Repair",
    midi: {item: [
        {pass: "preTargeting", priority: 50, macro: ({activity, actor, token, config}) => planRepair(activity, actor, token, config)}
    ]}
});
