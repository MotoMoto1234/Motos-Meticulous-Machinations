import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let boonName = "Boon: Severed Reaction";
let flag = "severedReactionBoon";
let paidFlag = "severedReactionPaid";
let reactionsMax = "flags.midi-qol.actions.reactionsMax";
let reactionsUsed = "flags.midi-qol.actions.reactionsUsed";
let feedActivity = "RatXsKuKVw4pTiPE";
let pendingCharges = new Set();

function isBoon(effect) {
    return effect.flags?.[moduleId]?.[flag] === true ||
        (effect.name === boonName && effect.changes.some(change => change.key === reactionsMax && Number(change.value) === 2));
}

function blockInvalidRecipient({workflow}) {
    let feed = workflow.activity?.id === feedActivity;
    let recipient = feed ? workflow.targets.first()?.actor : workflow.actor;
    if (!recipient || (feed && (workflow.targets.size !== 1 || recipient.uuid === workflow.actor.uuid))) {
        ui.notifications.warn("Feed To Other requires exactly one creature other than yourself.");
        return true;
    }
    if (recipient.appliedEffects.some(isBoon) || recipient.items.some(item => item.type === "feat" &&
        (item.flags?.[moduleId]?.[flag] === true || item.effects.some(isBoon)))) {
        ui.notifications.info(`${recipient.name} already has the Severed Reaction boon.`);
        return true;
    }
}

function combatFor(actor) {
    let participates = combat => combat?.started && combat.getCombatantsByActor(actor).length > 0;
    return participates(game.combat) ? game.combat : game.combats?.combats.find(participates);
}

function setRoundExpiry(actor, tracker) {
    if (!actor.appliedEffects.some(isBoon)) return;
    let combat = combatFor(actor);
    if (!combat) return;
    let specialDuration = tracker.flags.dae?.specialDuration ?? [];
    tracker.updateSource({
        duration: {combat: combat.id, rounds: 1, turns: null, seconds: null, startRound: combat.round, startTurn: 0},
        "flags.dae.specialDuration": [...new Set([...specialDuration.filter(value => value !== "turnStart" && value !== "turnStartSource"), "combatEnd"])]
    });
}

async function chargeSecondReaction(actor, tracker) {
    if (!tracker.changes.some(change => change.key === reactionsUsed && Number(change.value) === 2) ||
        !actor.effects.has(tracker.id) || !actor.appliedEffects.some(isBoon)) return;
    let combat = combatFor(actor);
    if (!combat || tracker.duration.combat !== combat || tracker.duration.startRound !== combat.round) return;
    let key = `${combat.uuid}:${combat.round}`;
    let claim = `${actor.uuid}:${key}`;
    if (actor.getFlag(moduleId, paidFlag) === key || pendingCharges.has(claim)) return;

    let level = Number(actor.system.details?.level);
    let flagUpdate = `flags.${moduleId}.${paidFlag}`;
    pendingCharges.add(claim);
    try {
        if (!Number.isInteger(level) || level < 1) {
            await actor.update({[flagUpdate]: key});
            await announce(actor, "No character level is available. The GM can adjudicate the HP cost.", true);
            return;
        }
        let hp = actor.system.attributes.hp.value;
        let loss = Math.min(hp, Math.floor(level / 2));
        let update = {[flagUpdate]: key};
        if (loss > 0) update["system.attributes.hp.value"] = hp - loss;
        await actor.update(update, {noConcentrationCheck: true});
        if (loss > 0) await announce(actor, `Second Reaction spent. Lost <strong>${loss} HP</strong>.`, !actor.hasPlayerOwner);
    } finally {
        pendingCharges.delete(claim);
    }
}

async function announce(actor, text, gmOnly) {
    let chat = ChatMessage.implementation;
    await chat.create({
        speaker: chat.getSpeaker({actor}),
        content: `<p><strong>Severed Reaction</strong></p><p>${text}</p>`,
        ...(gmOnly ? {whisper: chat.getWhisperRecipients("GM").map(user => user.id)} : {})
    });
}

Hooks.once("ready", () => {
    Hooks.on("midi-qol.preSetReactionUsed", setRoundExpiry);
    Hooks.on("midi-qol.setReactionUsed", async (actor, tracker) => {
        try {
            await chargeSecondReaction(actor, tracker);
        } catch (error) {
            console.error("Machinations could not apply Severed Reaction HP loss", error);
        }
    });
});

registerItemMacros({
    identifier: "mmmRareSeveredReaction",
    name: "Severed Reaction",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: blockInvalidRecipient}
        ]
    }
});
