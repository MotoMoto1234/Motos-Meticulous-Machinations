import {dispelLowLevelSpellEffects} from "../../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {choose} from "../../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

async function applyDispelHit(w, ammo, t, actor) {
    await dispelLowLevelSpellEffects(actor, ammo, choose);
}

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
