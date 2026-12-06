import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, mod, selectDocument, update} from "../../uncommon-consumables.mjs";

async function prepareSuppress(p, w, item) {
    p.suppressed = await selectDocument(
        w.actor,
        item,
        "Choose the eligible Greater Restoration effect to suspend.",
        w.actor.effects.filter((e) => !e.disabled && !e.isSuppressed && !e.transfer)
    );
    if (!p.suppressed) return true;
}

async function resolveSuppress(w, item, p) {
    let controller = await effect(w.actor, item, item.name, 3600, {flags: {suppressed: p.suppressed.uuid}});
    if (controller)
        await update(p.suppressed, {disabled: true, ["flags." + mod + ".suspension"]: controller.uuid});
}

export {prepareSuppress, resolveSuppress};

registerItemMacros({
    identifier: "mmmUncommonPotionOfReprieve",
    name: "Potion of Reprieve",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
