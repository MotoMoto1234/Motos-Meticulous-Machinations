import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    active,
    choose,
    claim,
    effect,
    embedded,
    recordProtection,
    remainingDamage,
    roll,
    state,
    utils
} from "../../uncommon-consumables.mjs";

async function itemBenefitsWrath(w, p) {
    let {r, item} = p,
        actor = p.target ?? w.actor,
        mode = r.special;

    let flags = {uncommonKind: mode};
    flags.force = await roll("2d8", item.name, actor);
    let changes = [];
    await effect(actor, item, item.name, {wrath: 60, jinx: 3600, fireShield: 86400, invulnerable: 6}[mode], {
        changes,
        flags,
        expires: []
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
    if (t && active(wrath, w.actor)) await utils().workflowUtils.applyDamage([t], state(wrath).force, "force");
}

export {itemBenefitsWrath, recordSpellDamage, wrathDamage};

export function wrathTriggers(macros, select = embedded) {
    macros.push(select("midi-actor", "applyDamage", "recordSpellDamage", "workflow, trigger.entity, ditem"));
    macros.push(select("midi-actor", "rollFinished", "wrathDamage", "workflow, trigger.entity"));
}

export let wrathActivities = {rollFinished: itemBenefitsWrath};

registerItemMacros({
    identifier: "mmmUncommonWrathfulSpirit",
    name: "Wrathful Spirit",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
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
