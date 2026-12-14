import {itemUse, useRange, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function itemBenefitsLove(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    let parent = await effect(actor, item, item.name, 600);
    if (parent) await grantAction(actor, item, parent, "First Creature Seen",
        {activation: {type: "special", override: true}, ...useRange(0)}, "mmmGrantLove");
}

async function useLoveGrant(w, parent) {
    let actor = w.actor;

    if (w.targets.size !== 1) return warn("Choose the first creature seen.");
    await effect(actor, w.item, "Charmed by " + w.targets.first().name, 3600, {
        statuses: ["charmed"],
        flags: {charmer: w.targets.first().actor.uuid}
    });
    await remove(parent);
}

registerItemMacros({
    identifier: "mmmUncommonPhilterOfLove",
    name: "Philter of Love",
    midi: {
        item: itemUse({rollFinished: itemBenefitsLove})
    }
});

registerItemMacros({
    identifier: "mmmGrantLove",
    name: "First Creature Seen",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useLoveGrant)}]}
});
