import {dispelLowLevelSpellEffects} from "../../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {choose} from "../../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";

async function applyDispelHit(w, ammo, t, actor) {
    await dispelLowLevelSpellEffects(actor, ammo, choose);
}

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
