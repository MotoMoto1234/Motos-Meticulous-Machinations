import {moduleId} from "../../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {data, mealValue} from "./recipes.mjs?mmm=2fbf96c57a942fd1079a";

export function spiceDice(plan) {
    return mealValue(plan, 2, 4, 8);
}

export function fallbackSpiceFeature(item, plan) {
    let id = "FiendSpiceRoll01";
    return {
        name: "Fiend Spice",
        type: "feat",
        img: item.img,
        system: {
            description: {value: "fallback spice roll"},
            activities: {
                [id]: {
                    _id: id, name: "Fallback Spice Roll", type: "heal",
                    activation: {type: "special", override: true},
                    range: {units: "self", override: true},
                    target: {affects: {type: "self"}, prompt: false, override: true},
                    consumption: {targets: [], spellSlot: false},
                    healing: {number: spiceDice(plan), denomination: 4, types: ["temphp"]}
                }
            }
        }
    };
}

let pendingRounds = new WeakMap();

async function grantCombatSpice(actor, combat, round) {
    let effect = actor.effects.find(effect => effect.active && data(effect)?.spice === "fiend");
    if (!effect) return;
    let previous = data(effect).spiceRound;
    if (previous?.combat === combat.id && previous.round >= round) return;
    let formula = spiceDice(data(effect)) + "d4";
    if (round === 1) formula = "{" + Array(10).fill(formula).join(",") + "}kh";
    let roll = await new Roll(formula).evaluate();
    if (!effect.active || actor.effects.get(effect.id) !== effect) return;
    await actor.applyTempHP(roll.total);
    await effect.setFlag(moduleId, "meal.spiceRound", {combat: combat.id, round});
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: "Fiend Spice"});
}

Hooks.on("updateCombat", async (combat, changes) => {
    let round = changes.round;
    if (!game.users.activeGM?.isSelf || !combat.started || !Number.isInteger(round) ||
        round < 1 || round < combat.previous?.round) return;
    let seconds = CONFIG.time.roundTime;
    if (round > 1 && Math.floor((round - 1) * seconds / 60) === Math.floor((round - 2) * seconds / 60)) return;
    let actors = new Set(combat.combatants.map(combatant => combatant.actor).filter(Boolean));
    let previous = pendingRounds.get(combat) ?? Promise.resolve();
    let next = previous.then(() => Promise.allSettled(
        [...actors].map(actor => grantCombatSpice(actor, combat, round))
    ));
    pendingRounds.set(combat, next);
    try {
        let results = await next;
        for (let result of results) {
            if (result.status === "rejected") console.error("Fiend Spice combat roll failed", result.reason);
        }
    } finally {
        if (pendingRounds.get(combat) === next) pendingRounds.delete(combat);
    }
});
