import {applyRiderTemplate, change, effect, granted, remove, riderSave} from "../../uncommon-consumables.mjs";

async function applyAnchorHit(w, ammo, t, actor) {
    let activity = ammo.system.activities.get(ammo.flags["chris-premades"].activityIdentifiers.ammunitionRider);
    let dc = activity.save.dc.value;
    let total = await riderSave(w, ammo, actor, activity);
    if (!Number.isFinite(total)) return;

    if (total < dc) {
        let e = await applyRiderTemplate(actor, ammo, activity);
        if (e) await granted(actor, ammo, e, "Escape Anchoring Arrow", "anchor");
    } else
        await effect(actor, ammo, "Slowed by Arrow", 6, {
            changes: ["walk", "climb", "fly", "swim", "burrow"]
                .filter((k) => actor.system.attributes.movement[k] > 0)
                .map((k) => change("system.attributes.movement." + k, 0.5, 1)),
            expires: ["turnStartSource"]
        });
}

export {applyAnchorHit};

export async function useAnchorGrant(w, parent) {
    let actor = w.actor;

    let result;
    [result] = (await actor.rollSavingThrow({ability: "str", target: 13})) ?? [];
    if (result && result.total >= 13) await remove(parent);
}

export let anchorAmmunition = {ranged: true, creature: true, postRollFinished: applyAnchorHit};
