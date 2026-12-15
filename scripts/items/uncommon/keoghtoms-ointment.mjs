import {itemUse} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {remove} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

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
