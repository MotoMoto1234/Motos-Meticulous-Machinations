import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {granted, remove} from "../../uncommon-consumables.mjs";

export async function grantEscape(t, item) {
    let parent = t.actor.effects.find((e) => e.origin?.includes(item.id) && e.statuses.has("restrained"));
    if (parent) await granted(t.actor, item, parent, "Break Binding Glue", "escape");
}

export async function escapeBind(workflow, parent) {
    let [result] = (await workflow.actor.rollAbilityCheck({ability: "str", target: 15})) ?? [];
    if (result?.total >= 15) await remove(parent);
}

registerItemMacros({
    identifier: "mmmUncommonBottledBind",
    name: "Bottled Bind",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
