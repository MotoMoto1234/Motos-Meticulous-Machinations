import {sceneFeet, feetLabel} from "../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

let firedBolts = new WeakSet();

async function arc({workflow, macroItem: bolt}) {
    if (workflow.aborted || !workflow.activity?.attack || workflow.ammunition?.uuid !== bolt?.uuid || firedBolts.has(workflow)) return;
    let creature = t => t.actor && t.actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(t.actor) !== "object";
    let hits = [...new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])])].filter(creature);
    let last = hits[0];
    if (!last) return;
    firedBolts.add(workflow);
    let used = new Set(hits.map(t => t.actor.uuid));
    let chosen = [];
    let session = promptSession(workflow.actor);
    for (let i = 0; i < 5; i++) {
        let from = last;
        let candidates = () =>
            MidiQOL.findNearby(null, from, sceneFeet(canvas.scene, 30), {includeIncapacitated: true}).filter(
                (t) => creature(t) && !used.has(t.actor.uuid)
            );
        let picks = candidates();
        if (!picks.length) break;
        let uuid = await buttons(
            session,
            bolt.name,
            `Choose the next creature within ${feetLabel(30)} of ` + foundry.utils.escapeHTML(from.name) + ".",
            [...picks.map((t) => [t.name, t.document.uuid]), ["Stop", "stop"]]
        );
        last = candidates().find((t) => t.document.uuid === uuid);
        if (!last) break;
        used.add(last.actor.uuid);
        chosen.push(uuid);
    }
    if (!chosen.length) return;
    let base = workflow.item.system.damage.base;
    let dice = Roll.replaceFormulaData((base.formula || "0") + " + @mod", workflow.activity.getRollData(), {
        missing: "0"
    });
    let id = "ChainbreakArc000";
    let parts = [
        {custom: {enabled: true, formula: dice}, types: [[...base.types][0] ?? "piercing"]},
        ...bolt.system.activities.get(id).toObject().damage.parts
    ];
    let projectile = bolt.clone({["system.activities." + id + ".damage.parts"]: parts}, {keepId: true});
    await MidiQOL.completeActivityUse(
        projectile.system.activities.get(id),
        {
            consume: false,
            midiOptions: {
                ignoreUserTargets: true,
                targetUuids: chosen,
                workflowOptions: {targetConfirmation: "none", autoRollDamage: "always", autoFastDamage: true}
            }
        },
        {configure: false}
    );
}

export {arc};
