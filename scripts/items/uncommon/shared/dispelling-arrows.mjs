import {dispelLowLevelSpellEffects} from "../../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {choose} from "../../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function applyDispelHit(w, ammo, t, actor) {
    await dispelLowLevelSpellEffects(actor, ammo, choose);
}

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
