import {reactionSlots} from "../game-mechanics/reaction-casts.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {animate} from "./necromancy-animation.mjs?mmm=fcf2b8787cae4e4d8ac9";

let moduleId = "motos-meticulous-machinations";
let title = "Pawn of the Wyrd";
let identifier = "pawnOfTheWyrd";
let activityId = "utilityPawOfThWy";
let trackerId = "dnd5ereaction000";
let reacting = new Set();
let casting = new Map();
let decisions = new WeakSet();

function used(actor) {
    return Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0);
}

function available(actor) {
    return !chrisPremades.utils.actorUtils.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false, false);
}

async function spend(actor) {
    let before = used(actor);
    await chrisPremades.utils.actorUtils.setReactionUsed(actor);
    if (used(actor) <= before) ui.notifications.warn(title + " could not mark a Reaction for " + actor.name + ". Check Midi reaction tracking.");
}

async function loseNext(actor) {
    let tracker = actor.effects.get(trackerId);
    if (!tracker) return ui.notifications.warn(title + " needs Midi reaction tracking to take the next Reaction.");
    let next = used(actor) + 1;
    let max = Number(actor.getFlag("midi-qol", "actions")?.reactionsMax ?? 1);
    if (next > max) {
        await tracker.setFlag(moduleId, identifier, game.combat.uuid);
        return;
    }
    // A lost extra Reaction does not trigger on-use costs such as Severed Reaction's HP loss.
    let changes = tracker.toObject().changes;
    for (let change of changes) {
        if (change.key === "flags.midi-qol.actions.reactionsUsed") change.value = String(next);
        if (change.key === "flags.midi-qol.actions.reaction") change.value = String(next >= max);
    }
    await tracker.update({changes});
}

Hooks.on("deleteActiveEffect", (effect, options) => {
    if (effect.id !== trackerId || !game.users.activeGM?.isSelf || !game.combat ||
        effect.flags?.[moduleId]?.[identifier] !== game.combat.uuid ||
        !["times-up:turnStart", "times-up:expired"].includes(options?.["expiry-reason"])) return;
    return spend(effect.parent);
});

function costs(activity) {
    let item = activity.item;
    if (!activity.canUse || item.flags.dnd5e?.cachedFor || (item.system.method === "spell" && !item.system.prepared) ||
        !chrisPremades.utils.activityUtils.canUse(activity)) return [];
    return reactionSlots(activity).sort((a, b) => a.level - b.level);
}

function prepare({activity, config}) {
    let cast = casting.get(activity.actor.uuid);
    if (!cast || cast.id !== config.workflow.workflowOptions.mmmWyrd || cast.activity.uuid !== activity.uuid ||
        cast.workflow || !cast.valid()) {
        ui.notifications.warn("Use Pawn of the Wyrd from the prompt when another creature takes a Reaction.");
        return true;
    }
    cast.workflow = config.workflow;
}

function finish({workflow}) {
    let cast = casting.get(workflow.actor.uuid);
    if (cast?.workflow === workflow && !workflow.aborted) cast.finished = true;
}

registerItemMacros({
    identifier: "mmmPawnOfTheWyrd", name: title,
    midi: {item: [
        {pass: "preTargeting", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: finish}
    ]}
});

async function offer(source, label, token, activity, current, privateUse) {
    let {actor, item} = activity;
    let valid = () => current() && token.document.object === token && token.actor === actor &&
        actor.items.get(item.id) === item && actor.inCombat && !reacting.has(actor.uuid) && available(actor);
    if (!valid() || casting.has(actor.uuid)) return false;
    let slots = costs(activity);
    if (!slots.length) return false;
    let session = promptSession(actor, valid);
    privateUse ||= token.document.hidden || token.document.disposition === CONST.TOKEN_DISPOSITIONS.SECRET || source.document.hidden ||
        source.document.disposition === CONST.TOKEN_DISPOSITIONS.SECRET;
    if (privateUse && !game.users.get(session.userId)?.isGM) return false;
    if (privateUse) session.rollMode = "gmroll";
    let escape = foundry.utils.escapeHTML;
    let key = await buttons(session, title,
        `<p><strong>${escape(source.name)}</strong> is using <strong>${escape(label)}</strong>. Spend ${escape(token.name)}’s Reaction to stop it?</p>
        <p>The creature spends its Reaction and keeps its slot or ability use. You also lose your next available Reaction, even if it’s this round.</p>`,
        [...slots.map(slot => [slot.label, slot.key]), ["Decline", "decline"]],
        {reaction: {feature: identifier, stage: "owner", img: item.img}});
    if (!valid() || casting.has(actor.uuid) || !slots.some(slot => slot.key === key)) return false;
    let slot = costs(activity).find(entry => entry.key === key);
    if (!slot) return false;
    let cast = {id: foundry.utils.randomID(), activity, valid};
    casting.set(actor.uuid, cast);
    try {
        let useSlot = key !== "innate";
        let workflow = await MidiQOL.completeActivityUse(activity.uuid, {
            spell: useSlot ? {slot: key} : undefined,
            scaling: useSlot ? slot.level - item.system.level : false,
            consume: {spellSlot: useSlot, resources: true},
            midiOptions: {
                targetUuids: [token.document.uuid], ignoreUserTargets: true, configureDialog: false,
                workflowOptions: {targetConfirmation: "never", castUsesReaction: true, mmmWyrd: cast.id}
            }
        }, {configure: false}, privateUse ? {rollMode: "gmroll"} : {});
        if (!cast.finished || !workflow || workflow.aborted || !current()) return false;
        let payments = await Promise.allSettled([spend(source.actor), loseNext(actor)]);
        if (payments.some(result => result.status === "rejected")) ui.notifications.warn(title + " stopped the Reaction. Check both Reaction counters.");
        if (!privateUse && !workflow.chatCard?.blind && !item.flags.autoanimations?.isEnabled) {
            void animate(item, token, source, "beam", workflow.chatCard?.whisper);
        }
        return true;
    } finally {
        casting.delete(actor.uuid);
    }
}

async function interrupt(actor, label, source, privateUse = false) {
    let combat = game.combat;
    if (!game.users.activeGM?.isSelf || !combat || !canvas.ready || !actor.inCombat) return false;
    source ??= canvas.tokens.placeables.find(token => token.actor === actor);
    if (!source || source.actor !== actor || source.document.parent !== canvas.scene) return false;
    if (reacting.has(actor.uuid)) return true;
    let {turn, round} = combat;
    let before = used(actor);
    let current = () => game.users.activeGM?.isSelf && game.combat === combat && turn === combat.turn &&
        round === combat.round && source.document.object === source && source.actor === actor &&
        actor.inCombat && used(actor) === before;
    reacting.add(actor.uuid);
    try {
        let seen = new Set();
        for (let token of canvas.tokens.placeables) {
            let caster = token.actor;
            if (!caster?.inCombat || seen.has(caster.uuid) || reacting.has(caster.uuid) || casting.has(caster.uuid)) continue;
            let spell = caster.items.find(item => item.type === "spell" && item.flags["chris-premades"]?.info?.identifier === identifier &&
                item.system.activities.has(activityId) && costs(item.system.activities.get(activityId)).length);
            if (!spell) continue;
            seen.add(caster.uuid);
            if (await offer(source, label, token, spell.system.activities.get(activityId), current, privateUse)) return true;
            if (!current()) return true;
        }
        return false;
    } catch (error) {
        console.warn(title + " could not resolve the interruption", error);
        return !current();
    } finally {
        reacting.delete(actor.uuid);
    }
}

Hooks.once("ready", () => {
    let mod = game.modules.get(moduleId);
    mod.api = {...mod.api, pawnOfTheWyrd: {interrupt, reserved: actor => reacting.has(actor.uuid)}};
});

registerRequest(identifier, (sender, data) => {
    if (!game.users.activeGM?.isSelf || !canvas.ready || !game.combat || data.combat !== game.combat.uuid ||
        data.turn !== game.combat.turn || data.round !== game.combat.round) return false;
    let source = canvas.tokens.placeables.find(token => token.document.uuid === data.token);
    let actor = source?.actor;
    if (!actor || (!sender.isGM && !actor.testUserPermission(sender, "OWNER"))) return false;
    let item = actor.items.get(data.item);
    let activity = item?.system.activities.get(data.activity);
    if (!activity || (!activity.effectiveActivationType?.startsWith("reaction") && !activity.attack &&
        !(data.castUsesReaction && item.flags?.dnd5e?.cachedFor))) return false;
    return interrupt(actor, item.name, source, data.privateUse);
});

async function check(workflow, activity, privateUse, castUsesReaction) {
    let gm = game.users.activeGM;
    let combat = game.combat;
    let token = workflow.token;
    if (!gm?.active || !combat || !token?.actor?.inCombat || token.actor.uuid !== activity.actor.uuid) return false;
    if (gm.isSelf) return interrupt(token.actor, activity.item.name, token, privateUse);
    try {
        return await requestUser(gm.id, identifier, {
            token: token.document.uuid, item: activity.item.id, activity: activity.id, privateUse, castUsesReaction,
            combat: combat.uuid, round: combat.round, turn: combat.turn
        });
    } catch (error) {
        console.warn(title + " could not reach the GM", error);
        return false;
    }
}

Hooks.on("dnd5e.preActivityConsumption", (activity, config, message) => {
    let workflow = config.workflow;
    let options = workflow?.workflowOptions;
    if (!workflow || workflow.aborted || options?.notReaction || !(workflow.itemUsesReaction || options?.castUsesReaction) ||
        !game.combat || !activity.actor?.inCombat) return;
    if (decisions.has(workflow)) return false;
    decisions.add(workflow);
    let mode = message?.rollMode ?? message?.data?.rollMode ?? workflow.rollOptions?.rollMode ?? game.settings.get("core", "rollMode");
    let privateUse = !!(message?.data?.blind || message?.data?.whisper?.length || (mode && mode !== "publicroll" && mode !== "roll"));
    // Only the scaled use clone is wrapped. D&D 5e awaits this after validation and before writing any costs.
    let prepareUpdates = activity._prepareUsageUpdates;
    activity._prepareUsageUpdates = async function (...args) {
        activity._prepareUsageUpdates = prepareUpdates;
        let updates = await prepareUpdates.apply(this, args);
        if (!updates || workflow.aborted) return false;
        if (await check(workflow, activity, privateUse, !!options?.castUsesReaction)) {
            ui.notifications.info("Reaction stopped. No spell slot or ability use was spent.");
            return false;
        }
        return workflow.aborted ? false : updates;
    };
});
