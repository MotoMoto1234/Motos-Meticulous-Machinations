import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {state, change, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function itemPreparationFriendship(w, p) {
    if (w.targets.size < 2 || w.targets.size > 8) return warn("Target two to eight diners.");
}

async function itemBenefitsFriendship(w, p) {
    let {item} = p;
    for (let actor of new Set([...w.targets].map(t => t.actor))) {
        let parent = await effect(actor, item, item.name, 86400);
        if (parent) await grantAction(actor, item, parent, "Link or Unlink Hands",
            {activation: {type: "special", override: true}}, "mmmGrantFlight");
    }
}

async function useFlightGrant(w, parent) {
    let actor = w.actor;

    let existing = actor.effects.find((e) => state(e).toggleParent === parent.uuid);
    if (existing) await remove(existing);
    else {
        let changes = [change("system.attributes.movement.fly", 60, 4)];
        let e = await effect(actor, w.item, w.item.name, null, {changes, flags: {toggleParent: parent.uuid}});
        if (e) await chrisPremades.utils.effectUtils.addDependent(parent, [e]);
    }
}

registerItemMacros({
    identifier: "mmmUncommonGrandFriendship",
    name: "Grand Friendship",
    midi: {
        item: itemUse({beforeTargetCheck: itemPreparationFriendship, rollFinished: itemBenefitsFriendship})
    }
});

registerItemMacros({
    identifier: "mmmGrantFlight",
    name: "Link or Unlink Hands",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useFlightGrant)}]}
});
