import {damagedAmmunitionTarget, finishAmmunitionRiders, queueAmmunitionRider} from "../../shared/selected-ammunition.mjs?mmm=e2c636f045d744196ea5";
import {riderSave} from "../../../lib/utilities/damage.mjs?mmm=e2c636f045d744196ea5";

export async function resolveParalyzingAmmunitionAfterDamage({workflow, macroItem, args}) {
    let pass = args[0].macroPass;
    if (workflow.aborted || !workflow.activity?.attack || workflow.ammunition?.uuid !== macroItem.uuid) return;
    if (pass === "postRollFinished") return finishAmmunitionRiders(workflow);
    if (pass !== "preDamageApplication") return;
    let target = damagedAmmunitionTarget(workflow);
    if (!target || target.actor.type === "vehicle" || chrisPremades.utils.actorUtils.typeOrRace(target.actor) === "object") return;
    let macroActivity = macroItem.system.activities.get(macroItem.flags["chris-premades"].activityIdentifiers.paralyzingAmmunitionSave);
    if (!macroActivity) return;
    let source = workflow.token?.combatant;
    let combat = source?.combat;
    let sourceTurn = combat?.turns.findIndex(c => c.id === source.id) ?? -1;
    let timing = combat?.started && sourceTurn >= 0 && combat.getCombatantsByToken(target.document).length
        ? {combatId: combat.id, round: combat.round, turn: combat.turn, sourceId: source.id,
            expireRound: combat.round + (sourceTurn <= combat.turn ? 1 : 0)}
        : {startTime: game.time.worldTime};
    queueAmmunitionRider(workflow, target, () => resolveSave(workflow, macroItem, macroActivity, target, timing));
}

async function resolveSave(workflow, macroItem, macroActivity, target, timing) {
    let template = macroActivity.applicableEffects.find(effect => effect.statuses.has("paralyzed"));
    let dc = macroActivity.save.dc.value;
    if (!template || !Number.isFinite(dc) || expired(timing)) return;
    let {actorUtils, genericUtils} = chrisPremades.utils;
    let victim = target.actor;
    if (!victim || victim.statuses.has("dead") || actorUtils.checkTrait(victim, "ci", "paralyzed")) return;
    try {
        let total = await riderSave(workflow, macroItem, victim, macroActivity);
        if (
            !Number.isFinite(total) ||
            total >= dc ||
            victim.statuses.has("dead") ||
            actorUtils.checkTrait(victim, "ci", "paralyzed")
        )
            return;
        if (expired(timing)) return;
        let sourceUuid = workflow.actor.uuid;
        let previous = victim.effects.filter(
            (effect) => effect.flags["chris-premades"]?.paralyzingAmmunition?.sourceUuid === sourceUuid
        );
        let data = template.toObject();
        delete data._id;
        data.origin = workflow.item.uuid;
        data.duration = timing.combatId
            ? {startRound: timing.round, startTurn: timing.turn}
            : {seconds: CONFIG.time.roundTime, startTime: timing.startTime};
        data.flags.dae.specialDuration = timing.combatId ? ["turnEndSource", "combatEnd"] : [];
        data.flags["chris-premades"] = {paralyzingAmmunition: {sourceUuid}};
        let [effect] = await genericUtils.createEmbeddedDocuments(victim, "ActiveEffect", [data]);
        if (effect && previous.length)
            await genericUtils.deleteEmbeddedDocuments(
                victim,
                "ActiveEffect",
                previous.map((doc) => doc.id)
            );
    } catch (error) {
        console.error(`${macroItem.name} could not resolve its Constitution save or apply Paralyzed`, error);
        ui.notifications.warn(`${macroItem.name} could not finish resolving for ${victim.name}.`);
    }
}

function expired(timing) {
    if (!timing.combatId) return game.time.worldTime >= timing.startTime + CONFIG.time.roundTime;
    let combat = game.combats.get(timing.combatId);
    let end = combat?.turns.findIndex(c => c.id === timing.sourceId) ?? -1;
    return !combat?.started || end < 0 || combat.round > timing.expireRound ||
        (combat.round === timing.expireRound && combat.turn > end);
}
