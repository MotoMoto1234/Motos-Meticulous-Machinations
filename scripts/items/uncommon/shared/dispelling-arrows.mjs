import {dispelLowLevelSpellEffects} from "../../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {choose} from "../../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

async function applyDispelHit(w, ammo, t, actor) {
    await dispelLowLevelSpellEffects(actor, ammo, choose);
}

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
