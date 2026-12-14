export function applyIcedSteel({workflow, macroItem: ammo}) {
    if (workflow.aborted || workflow.ammunition?.uuid !== ammo.uuid || !workflow.activity?.attack ||
        !(workflow.hitTargets?.size || workflow.hitTargetsEC?.size)) return;
    let base = workflow.damageRolls?.[0]?.options.type;
    if (!base || base === "cold") return;
    workflow.damageDetail = workflow.damageDetail.map(part => part.type === base ? {...part, mmmIcedSteel: true} : part);
}

Hooks.on("dnd5e.preCalculateDamage", (actor, parts, options) => {
    if (!options.midi?.isHit || !parts.some(p => p.mmmIcedSteel)) return;
    for (let part of parts) {
        if (!part.mmmIcedSteel) continue;
        delete part.mmmIcedSteel;
        let score = type => actor.calculateDamage([{...part, type}], {...options, midi: {...options.midi, noCalc: true}})
            ?.reduce?.((n, d) => n + d.value, 0);
        if (score("cold") > score(part.type)) part.type = "cold";
    }
});
