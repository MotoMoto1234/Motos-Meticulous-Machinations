import {prepareConsumableTrigger, resolveConsumableTrigger} from "../../shared/consumable-activity.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

export function prepareSeedMount(r, config) {
    if (r.special === "seedMount") {
        config.actorUpdates["system.abilities.int.value"] = 14;
        config.actorUpdates["system.traits.languages.value"] = ["common"];
        config.actorUpdates["system.traits.languages.custom"] = "Umbral";
    }
}

registerItemMacros({
    identifier: "mmmCommonStallionSeed",
    name: "Stallion Seed",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
