import {itemUse, roll, choose} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {recordProtection, remainingDamage} from "../../lib/utilities/damage.mjs?mmm=2fbf96c57a942fd1079a";
import {claim, state, active, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function itemBenefitsWrath(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    await effect(actor, item, item.name, 60, {
        flags: {uncommonKind: "wrath", force: await roll("2d8", item.name, actor)},
        macros: {midi: {actor: ["mmmEffectRecordSpellDamage", "mmmEffectWrathDamage"]}}
    });
}

let spellRows = new WeakMap();

function recordSpellDamage(w, e, row) {
    if (w.aborted || w.item?.type !== "spell" || !active(e, w.actor) || !row?.targetUuid) return;
    recordProtection(row, [...w.targets].find((t) => t.document.uuid === row.targetUuid)?.actor);
    let rows = spellRows.get(w) ?? new Set();
    rows.add(row);
    spellRows.set(w, rows);
}

async function wrathDamage(w, wrath) {
    if (!active(wrath, w.actor) || w.aborted || w.item.type !== "spell" || !claim(w, wrath.uuid)) return;
    let hurt = new Set(
        [...(spellRows.get(w) ?? [])]
            .filter((row) => remainingDamage(row) > 0 && (!w.activity?.attack || row.wasHit))
            .map((row) => row.targetUuid)
    );
    let victims = [...w.targets].filter((t) => t.actor && hurt.has(t.document.uuid));
    if (!victims.length) return;
    let id = await choose(w.actor, wrath.name, "Apply the stored force damage?", [
        ...victims.map((t) => [t.name, t.id]),
        ["Skip", "skip"]
    ]);
    let t = victims.find((t) => t.id === id);
    if (t && active(wrath, w.actor)) await chrisPremades.utils.workflowUtils.applyDamage([t], state(wrath).force, "force");
}

registerItemMacros({
    identifier: "mmmUncommonWrathfulSpirit",
    name: "Wrathful Spirit",
    midi: {
        item: itemUse({rollFinished: itemBenefitsWrath})
    }
});

registerItemMacros({
    identifier: "mmmEffectRecordSpellDamage",
    name: "Wrathful Spirit",
    midi: {
        actor: [
            {pass: "applyDamage", priority: 50, macro: ({workflow, trigger, ditem}) => recordSpellDamage(workflow, trigger.entity, ditem)}
        ]
    }
});

registerItemMacros({
    identifier: "mmmEffectWrathDamage",
    name: "Wrathful Spirit",
    midi: {
        actor: [
            {pass: "rollFinished", priority: 50, macro: ({workflow, trigger}) => wrathDamage(workflow, trigger.entity)}
        ]
    }
});
