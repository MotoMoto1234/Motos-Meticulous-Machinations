import {itemUse, failed} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {remove} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function grantEscape(t, item) {
    let parent = t.actor.effects.find((e) => e.origin?.includes(item.id) && e.statuses.has("restrained"));
    if (parent) await grantAction(t.actor, item, parent, "Break Binding Glue", {}, "mmmGrantEscape");
}

async function escapeBind(workflow, parent) {
    let [result] = (await workflow.actor.rollAbilityCheck({ability: "str", target: 15})) ?? [];
    if (result?.total >= 15) await remove(parent);
}

registerItemMacros({
    identifier: "mmmUncommonBottledBind",
    name: "Bottled Bind",
    midi: {
        item: itemUse({
            recipient: false,
            async rollFinished(w, {item}) {
                for (let target of failed(w)) await grantEscape(target, item);
            }
        })
    }
});

registerItemMacros({
    identifier: "mmmGrantEscape",
    name: "Break Binding Glue",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(escapeBind)}]}
});
