import {applyRiderTemplate, choose, granted, remove} from "../../uncommon-consumables.mjs";

async function applyTreantHit(w, ammo, t, actor) {
    let activity = ammo.system.activities.get(ammo.flags["chris-premades"].activityIdentifiers.ammunitionRider);
    let e = await applyRiderTemplate(actor, ammo, activity);
    if (e) await granted(actor, ammo, e, "Escape Treant Vines", "treant");
}

export {applyTreantHit};

export async function useTreantGrant(w, parent) {
    let actor = w.actor;

    let result;
    {
        let skill = await choose(actor, w.item.name, "Choose the escape check.", [
            ["Athletics", "ath"],
            ["Acrobatics", "acr"]
        ]);
        if (!skill) return;
        [result] = (await actor.rollSkill({skill, target: 15})) ?? [];
    }
    if (result && result.total >= 15) await remove(parent);
}

export let treantAmmunition = {creature: true, damage: true, postRollFinished: applyTreantHit};
