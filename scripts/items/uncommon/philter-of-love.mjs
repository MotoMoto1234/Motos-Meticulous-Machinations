import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, grantAction, recipientActions, remove, useRange, warn} from "../../uncommon-consumables.mjs";

async function itemBenefitsLove(w, p) {
    let {r, item} = p,
        actor = p.target ?? w.actor,
        mode = r.special;

    let diners = [actor];
    for (let diner of new Set(diners)) {
        let parent = await effect(diner, item, item.name, 600);
        let [label, feature] = recipientActions[mode];
        if (parent)
            await grantAction(
                diner,
                item,
                parent,
                label,
                {activation: {type: "special", override: true}, ...useRange(0)},
                feature
            );
    }
}

export {itemBenefitsLove};

export async function useLoveGrant(w, parent) {
    let actor = w.actor;

    if (w.targets.size !== 1) return warn("Choose the first creature seen.");
    await effect(actor, w.item, "Charmed by " + w.targets.first().name, 3600, {
        statuses: ["charmed"],
        flags: {charmer: w.targets.first().actor.uuid}
    });
    await remove(parent);
}

export let loveActivities = {rollFinished: itemBenefitsLove};

registerItemMacros({
    identifier: "mmmUncommonPhilterOfLove",
    name: "Philter of Love",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
