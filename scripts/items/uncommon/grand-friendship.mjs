import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    change,
    effect,
    grantAction,
    recipientActions,
    remove,
    state,
    utils,
    warn
} from "../../uncommon-consumables.mjs";

async function itemPreparationFriendship(w, p) {
    if (w.targets.size < 2 || w.targets.size > 8) return warn("Target two to eight diners.");
}

async function itemBenefitsFriendship(w, p) {
    let {r, item} = p,
        mode = r.special;

    let diners = [...w.targets].map((t) => t.actor);
    for (let diner of new Set(diners)) {
        let parent = await effect(diner, item, item.name, 86400);
        let [label, feature] = recipientActions[mode];
        if (parent)
            await grantAction(
                diner,
                item,
                parent,
                label,
                {activation: {type: "special", override: true}, ...{}},
                feature
            );
    }
}

export {itemBenefitsFriendship, itemPreparationFriendship};

export async function useFlightGrant(w, parent) {
    let actor = w.actor;

    let existing = actor.effects.find((e) => state(e).toggleParent === parent.uuid);
    if (existing) await remove(existing);
    else {
        let changes = [change("system.attributes.movement.fly", 60, 4)];
        let e = await effect(actor, w.item, w.item.name, null, {changes, flags: {toggleParent: parent.uuid}});
        if (e) await utils().effectUtils.addDependent(parent, [e]);
    }
}

export let friendshipActivities = {
    beforeTargetCheck: itemPreparationFriendship,
    rollFinished: itemBenefitsFriendship
};

registerItemMacros({
    identifier: "mmmUncommonGrandFriendship",
    name: "Grand Friendship",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
