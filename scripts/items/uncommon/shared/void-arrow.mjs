async function voidDamageRoll(w, hits) {
    let changed = false;
    for (let damage of w.damageRolls ?? []) {
        if (damage.options.type === "piercing") {
            damage.options.type = "psychic";
            changed = true;
        }
        for (let term of damage.terms ?? []) {
            if (term.flavor?.trim().toLowerCase() !== "piercing") continue;
            term.options.flavor = "psychic";
            changed = true;
        }
    }
    if (changed) await w.setDamageRolls(w.damageRolls);
    return;
}

export {voidDamageRoll};

export let voidAmmunition = {postDamageRoll: voidDamageRoll};
