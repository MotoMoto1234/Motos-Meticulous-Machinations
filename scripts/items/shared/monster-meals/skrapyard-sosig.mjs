

export async function gainSosigTempHP(effect, plan) {
    if (plan.id !== "skrapyardSosigLegendary") return;
    let actor = effect.parent;
    let hp = Math.max(1, (plan.uncommon ? 0 : 2) + actor.system.abilities.cha.mod);
    if ((actor.system.attributes.hp.temp ?? 0) < hp)
        await chrisPremades.utils.genericUtils.update(actor, {"system.attributes.hp.temp": hp});
}
