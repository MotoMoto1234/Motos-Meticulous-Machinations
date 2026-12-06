import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect} from "../../uncommon-consumables.mjs";

async function itemBenefitsMind(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    let ability = p.choice === "Wisdom" ? "wis" : "int",
        changes = [];
    for (let s of ["ath", "acr"])
        changes.push(
            change("system.skills." + s + ".value", 1, 4),
            change("system.skills." + s + ".ability", ability)
        );
    await effect(actor, item, item.name, 86400, {changes});
}

export {itemBenefitsMind};

export let mindActivities = {rollFinished: itemBenefitsMind};

registerItemMacros({
    identifier: "mmmUncommonMindOverMight",
    name: "Mind Over Might",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
