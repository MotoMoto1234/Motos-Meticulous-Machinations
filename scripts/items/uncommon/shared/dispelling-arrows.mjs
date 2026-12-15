import {dispelLowLevelSpellEffects} from "../../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {choose} from "../../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";

async function applyDispelHit(w, ammo, t, actor) {
    await dispelLowLevelSpellEffects(actor, ammo, choose);
}

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
