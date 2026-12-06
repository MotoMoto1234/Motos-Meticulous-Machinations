import {dispel} from "./liquid-dispel.mjs";

async function applyDispelHit(w, ammo, t, actor) {
    await dispel(actor, ammo);
    return;
}

export {applyDispelHit};

export let dispelAmmunition = {damage: true, postRollFinished: applyDispelHit};
