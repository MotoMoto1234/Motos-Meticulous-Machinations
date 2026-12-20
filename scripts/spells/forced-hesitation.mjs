import {reactionDistance, reactionSlots} from "../game-mechanics/reaction-casts.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {rangeInFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {animate} from "./necromancy-animation.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";

let title = "Forced Hesitation";
let activityId = "saveForcedHesita";
let latest = new WeakMap();
let casts = new WeakMap();
let queue = Promise.resolve();

function current(combatant, roll) {
    let combat = game.combat;
    return combat && combatant.parent === combat && combat.combatants.get(combatant.id) === combatant &&
        combat.round === roll.round && combatant.initiative === roll.value && latest.get(combatant)?.id === roll.id &&
        combatant.token?.object === roll.target && roll.target.document.parent === canvas.scene;
}

function visible(source, target, activity) {
    if (!source?.actor || !target?.actor || source.document.parent !== canvas.scene ||
        target.document.parent !== canvas.scene || source.document.object !== source ||
        target.document.object !== target || !MidiQOL.isTargetable(target)) return false;
    if (source === target) return !source.actor.statuses.has("blinded");
    let distance = reactionDistance(source, target);
    return distance >= 0 && distance <= rangeInFeet(activity.range, 60) &&
        chrisPremades.utils.tokenUtils.canSee(source, target);
}

function available(actor) {
    return !chrisPremades.utils.actorUtils.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false, false);
}

function costs(activity) {
    let {item} = activity;
    if (!activity.canUse || item.flags.dnd5e?.cachedFor || (item.system.method === "spell" && !item.system.prepared) ||
        !chrisPremades.utils.activityUtils.canUse(activity)) return [];
    return reactionSlots(activity).sort((a, b) => a.level - b.level);
}

async function offer(combatant, roll, source, activity, privateRoll) {
    let {actor, item} = activity;
    let valid = () => game.users.activeGM?.isSelf && current(combatant, roll) && !combatant.hidden &&
        source.actor === actor && actor.items.get(item.id) === item && available(actor) && visible(source, roll.target, activity);
    if (!valid()) return;
    let choices = costs(activity);
    if (!choices.length) return;
    let session = promptSession(actor, valid);
    let owner = game.users.get(session.userId);
    privateRoll ||= source.document.hidden || roll.target.document.disposition === CONST.TOKEN_DISPOSITIONS.SECRET;
    if (!owner?.isGM && privateRoll) return;
    if (privateRoll) session.rollMode = "gmroll";
    let escape = foundry.utils.escapeHTML;
    let key = await buttons(session, title,
        `<p><strong>${escape(roll.target.name)}</strong> just rolled Initiative. Spend <strong>${escape(source.name)}’s Reaction</strong> to force a Wisdom save?</p>
        <p>On a failure, the creature takes Psychic damage and loses Initiative equal to the highest d4.</p>`,
        [...choices.map(slot => [`${slot.label} · ${(slot.level ?? item.system.level) + 2}d4`, slot.key]), ["Decline", "decline"]],
        {reaction: {feature: "forcedHesitation", stage: "owner", img: item.img}});
    if (!valid() || !choices.some(choice => choice.key === key)) return;
    let slot = costs(activity).find(option => option.key === key);
    if (!slot) return;
    let useSlot = key !== "innate";
    await MidiQOL.completeActivityUse(activity.uuid, {
        spell: useSlot ? {slot: key} : undefined,
        scaling: useSlot ? slot.level - item.system.level : false,
        consume: {spellSlot: useSlot, resources: true},
        midiOptions: {
            targetUuids: [roll.target.document.uuid], ignoreUserTargets: true, configureDialog: false,
            workflowOptions: {targetConfirmation: "never", autoRollDamage: "always", fastForwardDamage: true,
                mmmHesitation: {id: roll.id, value: roll.value, round: roll.round, source: source.id, privateRoll}}
        }
    }, {configure: false}, privateRoll ? {rollMode: "gmroll"} : {});
}

async function react(combatant, roll, privateRoll) {
    let offered = new Set();
    for (let source of canvas.tokens.placeables) {
        if (!current(combatant, roll)) break;
        let actor = source.actor;
        if (!actor || offered.has(actor.uuid)) continue;
        let item = actor.items.find(item => item.flags["chris-premades"]?.info?.identifier === "forcedHesitation" &&
            item.system.activities.has(activityId) && costs(item.system.activities.get(activityId)).length);
        let activity = item?.system.activities.get(activityId);
        if (!activity || !visible(source, roll.target, activity)) continue;
        offered.add(actor.uuid);
        await offer(combatant, roll, source, activity, privateRoll);
    }
}

Hooks.on("createChatMessage", message => {
    if (!message.getFlag("core", "initiativeRoll") || !canvas.ready || !game.combat || !message.rolls.length ||
        message.speaker.scene !== canvas.scene.id || !message.speaker.token) return;
    let [combatant] = game.combat.getCombatantsByToken(message.speaker.token);
    let target = combatant?.token?.object;
    if (!target?.actor || combatant.hidden || target.document.hidden || !message.isContentVisible ||
        (!message.author?.isGM && !target.actor.testUserPermission(message.author, "OWNER")) ||
        !Number.isFinite(combatant.initiative) || message.rolls[0].total !== combatant.initiative ||
        latest.get(combatant)?.id === message.id) return;
    let roll = {id: message.id, value: combatant.initiative, round: game.combat.round, target};
    latest.set(combatant, roll);
    if (!game.users.activeGM?.isSelf) return;
    let privateRoll = !!(message.blind || message.whisper.length);
    queue = queue.then(() => react(combatant, roll, privateRoll)).catch(error => console.error(title, error));
    return queue;
});

function prepare({activity, token, config}) {
    let workflow = config.workflow;
    let request = workflow.workflowOptions.mmmHesitation;
    let targets = config.midiOptions.targetsToUse ?? game.user.targets;
    let target = targets.size === 1 ? [...targets][0] : null;
    let combatant = target && game.combat?.getCombatantsByToken(target.id)[0];
    let roll = combatant && {target, id: latest.get(combatant)?.id, value: combatant.initiative, round: game.combat.round};
    if (!roll || !Number.isFinite(roll.value) || !current(combatant, roll) || !available(activity.actor) ||
        !visible(token, target, activity) || (request && (request.id !== roll.id || request.value !== roll.value ||
            request.round !== roll.round || request.source !== token.id))) {
        ui.notifications.warn("Forced Hesitation needs an available Reaction and one visible creature in range who just rolled Initiative.");
        return true;
    }
    config.midiOptions.targetsToUse = new Set([target]);
    workflow.workflowOptions.ignoreUserTargets = true;
    casts.set(workflow, {combatant, roll, privateRoll: request?.privateRoll});
}

function highestDie(workflow) {
    let dice = workflow.damageRolls[0]?.dice.find(die => die.faces === 4);
    let results = dice?.results.filter(result => result.active !== false && !result.rerolled && !result.discarded);
    return Math.max(0, ...(results ?? []).map(result => result.result));
}

async function finish({workflow}) {
    let cast = casts.get(workflow);
    if (!cast || workflow.aborted) return;
    casts.delete(workflow);
    let {combatant, roll, privateRoll} = cast;
    let {target} = roll;
    let {actorUtils, genericUtils} = chrisPremades.utils;
    if (!workflow.actor.inCombat && !actorUtils.hasUsedReaction(workflow.actor)) await actorUtils.setReactionUsed(workflow.actor);
    if (!workflow.targets.has(target) || !workflow.tokenSaves?.[target.document.uuid] ||
        !workflow.failedSaves.has(target) || workflow.saves.has(target)) return;
    let penalty = highestDie(workflow);
    if (!penalty || !current(combatant, roll)) return;
    let initiative = roll.value - penalty;
    await genericUtils.update(combatant, {initiative}, {turnEvents: false});
    let trigger = latest.get(combatant);
    if (trigger && trigger.id === roll.id && trigger.value === roll.value) trigger.value = initiative;
    if (!privateRoll && !workflow.chatCard?.blind && !workflow.item.flags.autoanimations?.isEnabled) {
        void animate(workflow.item, workflow.token, target, "impact", workflow.chatCard?.whisper);
    }
}

registerItemMacros({
    identifier: "mmmForcedHesitation", name: title,
    midi: {item: [
        {pass: "preTargeting", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: finish}
    ]}
});
