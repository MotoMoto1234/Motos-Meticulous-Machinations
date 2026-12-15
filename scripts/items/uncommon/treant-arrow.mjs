import {choose} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {applyRiderTemplate} from "../../lib/utilities/damage.mjs?mmm=e2c636f045d744196ea5";
import {remove} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function applyTreantHit(w, ammo, t, actor) {
    let activity = ammo.system.activities.get(ammo.flags["chris-premades"].activityIdentifiers.ammunitionRider);
    let e = await applyRiderTemplate(actor, ammo, activity);
    if (e) await grantAction(actor, ammo, e, "Escape Treant Vines", {}, "mmmGrantTreant");
}

async function useTreantGrant(w, parent) {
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

registerItemMacros({
    identifier: "mmmGrantTreant",
    name: "Escape Treant Vines",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useTreantGrant)}]}
});
