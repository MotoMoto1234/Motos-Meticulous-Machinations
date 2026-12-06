import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, state, warn} from "../../uncommon-consumables.mjs";

async function preparePool(name, item) {
    if (name === "Open Healing Pool") {
        if (state(item).opened != null) return warn("This vial has already been opened.");
        await item.setFlag(mod, "opened", game.time.worldTime);
        return true;
    }
    if (state(item).opened == null || game.time.worldTime - state(item).opened >= 3600)
        return warn("A healing pool must be open and less than one hour old.");
}

export {preparePool};

registerItemMacros({
    identifier: "mmmUncommonEssenceOfTheRiverSpirit",
    name: "Essence of the River Spirit",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
