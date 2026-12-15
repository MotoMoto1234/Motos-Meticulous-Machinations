import {dispelLowLevelSpellEffects} from "../../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {choose} from "../../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";

async function applyDispelHit(w, ammo, t, actor) {
    await dispelLowLevelSpellEffects(actor, ammo, choose);
}

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
