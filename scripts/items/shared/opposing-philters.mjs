export async function cancelOpposingPhilters({trigger}, otherName) {
    let own = trigger.entity;
    let actor = own.parent;
    if (!actor?.effects?.has(own.id)) return;
    let others = actor.effects.filter(effect => effect.active && (effect.name === otherName || effect.name.startsWith(otherName + " - ")));
    if (others.length) await actor.deleteEmbeddedDocuments("ActiveEffect", [own.id, ...others.map(effect => effect.id)]);
}
