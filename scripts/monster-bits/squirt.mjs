import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {pick} from "../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {confirmed} from "../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {change, claim, state, update} from "../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

async function applySquirt(actor, item, combat, blind) {
    let kind = blind ? "squirtBlind" : "sap";
    let duration = combat?.started
        ? {startRound: combat.round, startTurn: combat.turn, combat: combat.id}
        : {seconds: CONFIG.time.roundTime, startTime: game.time.worldTime};
    let data = {
        name: blind ? "Squirt: Blinded" : "Squirt: Sap", img: item.img, origin: item.uuid, transfer: false, duration,
        changes: blind ? [] : [change("flags.midi-qol.disadvantage.attack.all", 1, 0)],
        statuses: blind ? ["blinded"] : [],
        flags: {
            dae: {stackable: "multi", specialDuration: blind ? ["turnEnd", "combatEnd"] : ["1Attack", "turnStartSource", "combatEnd"]},
            "motos-meticulous-machinations": {waterMonsterEffect: kind}
        }
    };
    let previous = actor.effects.find(e => e.origin === item.uuid && state(e).waterMonsterEffect === kind);
    if (previous) await update(previous, {...data, disabled: false});
    else await chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
}

async function squirt({workflow}) {
    if (workflow.aborted || !workflow.attackRoll || !claim(workflow, "mmmSquirt")) return;
    let manual = MidiQOL.configSettings().autoCheckHit === "none";
    let hits = confirmed(workflow);
    for (let target of workflow.targets) {
        if (!target.actor) continue;
        if (manual) {
            let name = foundry.utils.escapeHTML(target.name);
            let answer = await pick(workflow, `<p>Did the attack hit ${name}?</p>`, [["Hit", "hit"], ["Miss", "miss"]]);
            if (answer !== "hit") continue;
        } else if (!hits.has(target)) continue;
        await applySquirt(target.actor, workflow.item, workflow.token?.document.combatant?.combat, false);
        let eligible = () => !workflow.aborted && target.document.parent?.tokens.has(target.id)
            && !chrisPremades.utils.actorUtils.checkTrait(target.actor, "ci", "blinded");
        if (!workflow.isCritical || !eligible()) continue;
        let name = foundry.utils.escapeHTML(target.name);
        let answer = await buttons(promptSession(workflow.actor, eligible), "Squirt",
            `<p>Blind ${name} until the end of its next turn?</p>`, [["Blind Target", "blind"], ["Skip", "skip"]]);
        if (answer === "blind" && eligible()) await applySquirt(target.actor, workflow.item, target.document.combatant?.combat, true);
    }
}

registerItemMacros({
    identifier: "mmmSquirt", name: "Squirt",
    midi: {item: [{pass: "rollFinished", activities: ["attack"], priority: 50, macro: squirt}]}
});
