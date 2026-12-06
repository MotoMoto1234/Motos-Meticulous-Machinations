import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {warn} from "../shared/consumable-activity.mjs";

async function prepareArmor(w, p) {
    let {actor} = p;
    if (
        actor.items.some(
            (i) =>
                i.type === "equipment" &&
                i.system.equipped &&
                ["light", "medium", "heavy"].includes(i.system.type.value)
        )
    )
        return warn("Choose an unarmored creature.");
}

export {prepareArmor};

export function registerSpiritArmorItemUpdate(primaryGM, marker, remove) {
    Hooks.on("updateItem", async (item, changes) => {
        if (
            primaryGM() &&
            item.actor &&
            changes.system?.equipped &&
            ["light", "heavy", "medium"].includes(item.system.type?.value)
        ) {
            let e = marker(item.actor, "armor");
            if (e) await remove(e);
        }
    });
}

export let armorActivities = {preItemRoll: prepareArmor};

registerItemMacros({
    identifier: "mmmCommonSpiritArmor",
    name: "Spirit Armor",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
