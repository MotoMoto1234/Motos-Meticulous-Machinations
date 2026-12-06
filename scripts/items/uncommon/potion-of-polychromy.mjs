import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect, grantAction, recipientActions, remove, state, utils} from "../../uncommon-consumables.mjs";

async function itemBenefitsPolychromy(w, p) {
    let {r, item} = p,
        actor = p.target ?? w.actor,
        mode = r.special;

    let diners = [actor];
    for (let diner of new Set(diners)) {
        let parent = await effect(diner, item, item.name, 3600);
        let [label, feature] = recipientActions[mode];
        if (parent)
            await grantAction(
                diner,
                item,
                parent,
                label,
                {activation: {type: "bonus", override: true}, ...{}},
                feature
            );
    }
}

export {itemBenefitsPolychromy};

export async function useCamouflageGrant(w, parent) {
    let actor = w.actor;

    let existing = actor.effects.find((e) => state(e).toggleParent === parent.uuid);
    if (existing) await remove(existing);
    else {
        let changes = [change("system.skills.ste.roll.mode", 1)];
        let e = await effect(actor, w.item, w.item.name, null, {changes, flags: {toggleParent: parent.uuid}});
        if (e) await utils().effectUtils.addDependent(parent, [e]);
    }
}

export let polychromyActivities = {rollFinished: itemBenefitsPolychromy};

registerItemMacros({
    identifier: "mmmUncommonPotionOfPolychromy",
    name: "Potion of Polychromy",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
