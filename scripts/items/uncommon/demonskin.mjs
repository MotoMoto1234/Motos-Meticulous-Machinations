import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {confirmed} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {active, kind} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";

let demonTargets = new WeakMap();

function demonHit(w, e, t) {
    if (
        w.aborted ||
        !w.activity?.hasAttack ||
        w.item.type === "spell" ||
        w.item.system?.properties?.has("mgc") ||
        w.activity.midiProperties?.magicEffect ||
        !active(e, t.actor)
    )
        return;
    let targets = demonTargets.get(w) ?? new Set();
    targets.add(t.document.uuid);
    demonTargets.set(w, targets);
}

Hooks.on("midi-qol.preAllRollsComplete", (w) => {
    let eligible = demonTargets.get(w);
    if (!eligible || w.aborted) return;
    let targets = [...confirmed(w)].map((t) => t.document.uuid).filter((id) => eligible.has(id));
    if (targets.length)
        for (let part of [...(w.damageDetail ?? []), ...(w.bonusDamageDetail ?? [])])
            part.mmmDemonskinTargets = targets;
});

Hooks.on("dnd5e.calculateDamage", (actor, parts, options) => {
    let m = options?.midi;
    if (
        !m?.isHit ||
        !parts.some((part) => part.mmmDemonskinTargets?.includes(m.targetUuid)) ||
        !kind(actor, "demon")
    )
        return;
    for (let part of parts) {
        if (
            !part.mmmDemonskinTargets?.includes(m.targetUuid) ||
            !["piercing", "slashing", "bludgeoning"].includes(part.type) ||
            part.properties?.has("mgc") ||
            part.active?.resistance ||
            options.ignore === true ||
            options.ignore?.resistance === true ||
            options.ignore?.resistance?.has?.(part.type)
        )
            continue;
        part.value /= 2;
        part.active ??= {};
        part.active.resistance = true;
    }
});

async function onDemonhit({workflow, trigger}) {
    await demonHit(workflow, trigger.entity, trigger.token);
}

registerItemMacros({
    identifier: "mmmUncommonDemonskinDemonskinEffect",
    name: "Demonskin",
    midi: {
        actor: [
            {pass: "targetAttackRollComplete", priority: 50, macro: onDemonhit}
        ]
    }
});
