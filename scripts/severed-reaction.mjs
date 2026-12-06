const moduleId = "motos-meticulous-machinations";
const boonName = "Boon: Severed Reaction";
const flag = "severedReactionBoon";
const paidFlag = "severedReactionPaid";
const reactionsMax = "flags.midi-qol.actions.reactionsMax";
const reactionsUsed = "flags.midi-qol.actions.reactionsUsed";
const feedActivity = "RatXsKuKVw4pTiPE";

function isBoon(effect) {
    return effect.flags?.[moduleId]?.[flag] === true ||
        (effect.name === boonName && effect.changes.some(change => change.key === reactionsMax && Number(change.value) === 2));
}

function checkRecipient(workflow) {
    const feed = workflow.activity?.id === feedActivity;
    const recipient = feed ? workflow.targets.first()?.actor : workflow.actor;
    if (!recipient || (feed && (workflow.targets.size !== 1 || recipient.uuid === workflow.actor.uuid))) {
        ui.notifications.warn("Feed To Other requires exactly one creature other than yourself.");
        return false;
    }
    if (recipient.appliedEffects.some(isBoon) || recipient.items.some(item => item.type === "feat" &&
        (item.flags?.[moduleId]?.[flag] === true || item.effects.some(isBoon)))) {
        ui.notifications.info(`${recipient.name} already has the Severed Reaction boon.`);
        return false;
    }
    return true;
}

function combatFor(actor) {
    const participates = combat => combat?.started && combat.getCombatantsByActor(actor).length > 0;
    return participates(game.combat) ? game.combat : game.combats?.combats.find(participates);
}

function setRoundExpiry(actor, tracker) {
    if (!actor.appliedEffects.some(isBoon)) return;
    const combat = combatFor(actor);
    if (!combat) return;
    // Midi records the use. Times Up expires its tracker at the start of the next round.
    const specialDuration = tracker.flags.dae?.specialDuration ?? [];
    tracker.updateSource({
        duration: {combat: combat.id, rounds: 1, turns: null, seconds: null, startRound: combat.round, startTurn: 0},
        "flags.dae.specialDuration": [...new Set([...specialDuration.filter(value => value !== "turnStart" && value !== "turnStartSource"), "combatEnd"])]
    });
}

async function chargeSecondReaction(actor, tracker) {
    if (!tracker.changes.some(change => change.key === reactionsUsed && Number(change.value) === 2) ||
        !actor.effects.has(tracker.id) || !actor.appliedEffects.some(isBoon)) return;
    const combat = combatFor(actor);
    if (!combat || tracker.duration.startRound !== combat.round) return;
    const key = `${combat.uuid}:${combat.round}`;
    if (actor.getFlag(moduleId, paidFlag) === key) return;

    const level = Number(actor.system.details?.level);
    const flagUpdate = `flags.${moduleId}.${paidFlag}`;
    if (!Number.isInteger(level) || level < 1) {
        await actor.update({[flagUpdate]: key});
        await announce(actor, "No character level is available. The GM can adjudicate the HP cost.", true);
        return;
    }
    const hp = actor.system.attributes.hp.value;
    const loss = Math.min(hp, Math.floor(level / 2));
    if (loss <= 0) return;
    await actor.update({
        "system.attributes.hp.value": hp - loss,
        [flagUpdate]: key
    }, {noConcentrationCheck: true});
    await announce(actor, `Second Reaction spent. Lost <strong>${loss} HP</strong>.`, !actor.hasPlayerOwner);
}

async function announce(actor, text, gmOnly) {
    const chat = ChatMessage.implementation;
    await chat.create({
        speaker: chat.getSpeaker({actor}),
        content: `<p><strong>Severed Reaction</strong></p><p>${text}</p>`,
        ...(gmOnly ? {whisper: chat.getWhisperRecipients("GM").map(user => user.id)} : {})
    });
}

Hooks.once("ready", () => {
    CONFIG.MachinationsSeveredReaction = {checkRecipient};
    Hooks.on("midi-qol.preSetReactionUsed", setRoundExpiry);
    Hooks.on("midi-qol.setReactionUsed", async (actor, tracker) => {
        try {
            await chargeSecondReaction(actor, tracker);
        } catch (error) {
            console.error("Machinations could not apply Severed Reaction HP loss", error);
        }
    });
});
