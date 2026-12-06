import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, mod, state, warn} from "../shared/consumable-activity.mjs";

async function plantShrub(w, item) {
    if (w.activity.name === "Plant Shrub") {
        if (state(item).plantedAt != null) return warn("A shrub is already growing in this pot.");
        await item.setFlag(mod, "plantedAt", game.time.worldTime);
        await chat(w, "The shrub can awaken after 30 days of growth.");
        return true;
    }
    if (state(item).plantedAt == null || game.time.worldTime - state(item).plantedAt < 30 * 86400)
        return warn("This shrub needs 30 days of growth in the planted pot.");
}

export {plantShrub};

registerItemMacros({
    identifier: "mmmCommonPotOfAwakening",
    name: "Pot of Awakening",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
