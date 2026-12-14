import {itemUse} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {remove} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

export async function removePoisonParents(target) {
    for (let source of chrisPremades.utils.actorUtils.getEffects(target)) {
        if (
            !source.active ||
            source.flags?.dae?.autoCreated ||
            source.statuses.has(CONFIG.specialStatusEffects.CONCENTRATING)
        )
            continue;
        if (chrisPremades.utils.effectUtils.getConditions(source).has("poisoned") && source.parent.effects.has(source.id))
            await remove(source);
    }
}

registerItemMacros({
    identifier: "mmmUncommonKeoghtomsOintment",
    name: "Keoghtom's Ointment",
    midi: {
        item: itemUse({
            stock: manualStock("6d66f8fbd50bc095"),
            recipient: true,
            rollFinished: (w, {target}) => removePoisonParents(target)
        })
    }
});
