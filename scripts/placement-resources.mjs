export function sceneFeet(scene, feet) {
    let unit = (scene.grid.units || "ft").trim().toLowerCase().replace(/\.$/,"");
    let aliases = {feet:"ft", foot:"ft", meters:"m", metres:"m", meter:"m", metre:"m"};
    return dnd5e.utils.convertLength(feet,"ft",aliases[unit] ?? unit);
}

export function feetInPixels(scene, feet = 1) {
    return sceneFeet(scene,feet) * scene.grid.size / scene.grid.distance;
}

export function available(item, quantity) {
    return item?.actor?.items.get(item.id) === item && Number.isInteger(quantity) && quantity > 0
        && item.system.quantity === quantity && item.system.uses.value > 0;
}

export async function spendPlacedDose(item, activity, quantity) {
    let actor = item.actor, id = item.id, failure;
    try { await activity.consume({consume:{resources:true}},{}); }
    catch (error) { failure = error; }
    // A post-consumption hook can fail after the system has spent the dose.
    if ((actor.items.get(id)?.system.quantity ?? 0) !== quantity - 1)
        throw failure ?? new Error("The item could not be spent.");
}
