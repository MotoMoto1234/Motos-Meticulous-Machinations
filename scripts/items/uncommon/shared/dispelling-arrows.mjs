import {dispelLowLevelSpellEffects} from "../../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {choose} from "../../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

async function applyDispelHit(w, ammo, t, actor) {
    await dispelLowLevelSpellEffects(actor, ammo, choose);
}

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
