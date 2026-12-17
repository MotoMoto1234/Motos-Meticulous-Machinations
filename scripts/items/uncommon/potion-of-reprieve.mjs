import {itemUse, selectDocument} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {update, resumeSuppressed, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
    let controller = await effect(w.actor, item, item.name, 3600, {macros: cleanup, flags: {suppressed: p.suppressed.uuid}});
    if (controller)
        await update(p.suppressed, {disabled: true, ["flags." + mod + ".suspension"]: controller.uuid});
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfReprieve",
    name: "Potion of Reprieve",
    midi: {
        item: itemUse({
            preItemRoll: (w, p) => prepareSuppress(p, w, p.item),
            async rollFinished(w, p) {
                if (w.actor.effects.has(p.suppressed.id) && !p.suppressed.disabled) await resolveSuppress(w, p.item, p);
            }
        })
    }
});

let cleanup = registerEffectEnd("mmmEndReprieve", "Potion of Reprieve", resumeSuppressed);
