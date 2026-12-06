import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export async function applyMagicWeapon(marker, w) {
    if (marker(w.actor, "magicWeapons") && w.item.type === "weapon") {
        for (let r of w.damageRolls) r.options.properties = [...new Set([...(r.options.properties ?? []), "mgc"])];
        await w.setDamageRolls(w.damageRolls);
    }
}

registerItemMacros({
    identifier: "mmmCommonWonderJuice",
    name: "Wonder Juice",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
