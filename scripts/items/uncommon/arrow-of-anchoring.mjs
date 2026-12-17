import {applyRiderTemplate, riderSave} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {change, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function applyAnchorHit(w, ammo, t, actor) {
    let activity = ammo.system.activities.get(ammo.flags["chris-premades"].activityIdentifiers.ammunitionRider);
    let dc = activity.save.dc.value;
    let total = await riderSave(w, ammo, actor, activity);
    if (!Number.isFinite(total)) return;

    if (total < dc) {
        let e = await applyRiderTemplate(actor, ammo, activity);
        if (e) await grantAction(actor, ammo, e, "Escape Anchoring Arrow", {}, "mmmGrantAnchor");
    } else
        await effect(actor, ammo, "Slowed by Arrow", 6, {
            changes: ["walk", "climb", "fly", "swim", "burrow"]
                .filter((k) => actor.system.attributes.movement[k] > 0)
                .map((k) => change("system.attributes.movement." + k, 0.5, 1)),
            expires: ["turnStartSource"]
        });
}

async function useAnchorGrant(w, parent) {
    let actor = w.actor;

    let result;
    [result] = (await actor.rollSavingThrow({ability: "str", target: 13})) ?? [];
    if (result && result.total >= 13) await remove(parent);
}

export let anchorAmmunition = {ranged: true, creature: true, postRollFinished: applyAnchorHit};

registerItemMacros({
    identifier: "mmmGrantAnchor",
    name: "Escape Anchoring Arrow",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useAnchorGrant)}]}
});
