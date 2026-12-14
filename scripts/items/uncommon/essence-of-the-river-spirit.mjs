import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=24370fded662eafe645f";
import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let openHealingPoolId = "108e7fd94052a62b";

async function preparePool(w, {id, item, target}) {
    if (id === openHealingPoolId) {
        if (state(item).opened != null) return warn("This vial has already been opened.");
        await item.setFlag(mod, "opened", game.time.worldTime);
        return true;
    }
    if (!target) return warn("Choose one recipient.");
    if (state(item).opened == null || game.time.worldTime - state(item).opened >= 3600)
        return warn("A healing pool must be open and less than one hour old.");
}

registerItemMacros({
    identifier: "mmmUncommonEssenceOfTheRiverSpirit",
    name: "Essence of the River Spirit",
    midi: {
        item: itemUse({preItemRoll: preparePool})
    }
});

registerMedkitRule("essenceOfTheRiverSpirit", ["opened"]);
