import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {workflowDamageReaction} from "../lib/utilities/damage.mjs?mmm=809d70322e7e450942f5";
import {change, state, update} from "../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";

let queues = new WeakMap();
let identifier = "waterElementalFreeze";

function applyFreeze(item, hit) {
    let actor = item.actor;
    let combat = fromUuidSync(hit.targetUuid)?.combatant?.combat;
    let duration = combat?.started
        ? {seconds: null, rounds: null, turns: null, startRound: combat.round, startTurn: combat.turn, combat: combat.id}
        : {seconds: CONFIG.time.roundTime, startTime: game.time.worldTime, rounds: null, turns: null,
            startRound: null, startTurn: null, combat: null};
    if (!queues.has(actor)) queues.set(actor, new foundry.utils.Semaphore());
    return queues.get(actor).add(async () => {
        if (fromUuidSync(item.uuid) !== item) return;
        let units = actor.system.attributes.movement.units;
        let penalty = dnd5e.utils.convertLength(20, "ft", units);
        let data = {
            name: "Freeze (Speed −20 ft.)", img: item.img, origin: item.uuid, transfer: false, duration,
            changes: [change("system.attributes.movement.all", -penalty, 0)],
            flags: {
                dae: {stackable: "multi", specialDuration: ["turnEnd", "combatEnd"]},
                "motos-meticulous-machinations": {waterMonsterEffect: "freeze"}
            }
        };
        let previous = actor.effects.find(e => e.origin === item.uuid && state(e).waterMonsterEffect === "freeze");
        if (previous) await update(previous, {...data, disabled: false});
        else await chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
    });
}

let freeze = workflowDamageReaction(identifier, item => item.flags["chris-premades"]?.info?.identifier === identifier,
    ["cold"], applyFreeze);

registerItemMacros({
    identifier: "mmmWaterElementalFreeze", name: "Freeze",
    midi: {actor: [{pass: "targetApplyDamage", priority: 50,
        macro: ({workflow, ditem, trigger}) => freeze(workflow, ditem, trigger.entity)}]}
});
