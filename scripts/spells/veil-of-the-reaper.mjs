import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {confirmed} from "../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {active, state} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {animate} from "./necromancy-animation.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";

function turnKey(combat, turn, token) {
    return [combat.id, turn.round, turn.combatantId, token.id].join(".");
}

async function recordHit({workflow, trigger: {entity: veil}}) {
    let {actor, token} = workflow;
    let combat = token?.document.combatant?.parent;
    if (!combat?.started || !combat.isActive || !combat.combatant || !active(veil, actor) ||
        workflow.aborted || !workflow.attackRoll || !chrisPremades.utils.workflowUtils.isAttackType(workflow)) return;
    if (![...confirmed(workflow)].some(target => ["character", "npc"].includes(target.actor?.type))) return;
    let key = turnKey(combat, combat.current, token);
    if (state(veil).veilHit !== key) await chrisPremades.utils.genericUtils.setFlag(veil, moduleId, "veilHit", key);
}

function reachedCaster(combat, trigger) {
    let index = combat.turns.findIndex(turn => turn.tokenId === trigger.token.id);
    let nextRound = trigger.previousRound + Number(index <= trigger.previousTurn);
    return index < 0 || trigger.currentRound > nextRound ||
        (trigger.currentRound === nextRound && trigger.currentTurn >= index);
}

async function endTurn({trigger}) {
    let {entity: veil, token} = trigger;
    let hit = state(veil).veilHit;
    if (!hit || !token || !active(veil, token.actor)) return;
    let combat = token.document.combatant?.parent;
    if (!combat?.started || !combat.isActive || hit !== turnKey(combat, combat.previous, token) ||
        trigger.currentRound < trigger.previousRound ||
        (trigger.currentRound === trigger.previousRound && trigger.currentTurn <= trigger.previousTurn)) return;
    let {actor} = token;
    let {actorUtils, effectUtils} = chrisPremades.utils;
    await veil.unsetFlag(moduleId, "veilHit");
    if (combat.round !== trigger.currentRound || combat.turn !== trigger.currentTurn ||
        reachedCaster(combat, trigger) || !active(veil, actor) || actorUtils.checkTrait(actor, "ci", "invisible") ||
        actor.effects.some(effect => effect.active && effect.origin === veil.uuid && effect.statuses.has("invisible"))) return;
    let wasInvisible = actor.statuses.has("invisible");
    let effect = await effectUtils.createEffect(actor, {
        name: veil.name + " – Invisible", img: "icons/magic/perception/silhouette-stealth-shadow.webp",
        origin: veil.uuid, transfer: false, statuses: ["invisible"],
        flags: {dae: {stackable: "multi", specialDuration: ["turnStart", "combatEnd"]}}
    }, {identifier: "veilOfTheReaperInvisible", parentEntity: veil, animate: false});
    if (!effect?.active) return;
    if (!active(veil, actor) || !combat.started || combat.combatant?.actor === actor) {
        if (actor.effects.has(effect.id)) await effect.delete();
        return;
    }
    let item = effectUtils.getOriginItemSync(veil);
    if (item && !wasInvisible) await animate(item, token, token);
}

registerItemMacros({
    identifier: "mmmVeilOfTheReaper", name: "Veil of the Reaper",
    midi: {actor: [{pass: "rollFinished", priority: 50, macro: recordHit}]},
    combat: [{pass: "everyTurn", priority: 50, macro: endTurn}]
});
