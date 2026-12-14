export function visibleTarget({activity, token, config}) {
    let midi = config.midiOptions;
    let selected = midi?.targetsToUse?.size ? midi.targetsToUse :
        midi?.targetUuids?.length ? midi.targetUuids.map(uuid => fromUuidSync(uuid)) : game.user.targets;
    let targets = Array.from(selected ?? [], entry => entry?.object ?? entry);
    let caster = token ?? chrisPremades.utils.actorUtils.getFirstToken(activity.actor);
    if (targets.length !== 1 || !targets[0]?.actor || !caster || !MidiQOL.canSee(caster,targets[0])) {
        ui.notifications.warn(`${activity.item.name} requires one creature you can see.`);
        return;
    }
    return targets[0];
}

export function calculatedNecroticDamage(row) {
    let necrotic = row.damageDetail.reduce((sum, part) => sum + (part.type === "necrotic" ? part.value : 0), 0);
    return Math.max(0, Math.floor(Math.min(necrotic, row.totalDamage)));
}
