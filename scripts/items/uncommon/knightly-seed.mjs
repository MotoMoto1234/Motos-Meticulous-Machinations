import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {pick} from "../shared/consumable-activity.mjs";

export async function chooseSeedCreatures(w) {
    let skill = await pick(w, "Choose the check.", [
        ["Athletics", "ath"],
        ["Acrobatics", "acr"]
    ]);
    if (!skill) return true;
    let [result] = (await w.actor.rollSkill({skill})) ?? [];
    if (!result) return true;
    let names =
        result.total <= 10
            ? [
                  ["Knight", "mmKnight00000000"],
                  ["Warhorse", "mmWarhorse000000"]
              ]
            : result.total <= 15
              ? [["Wyvern", "mmWyvern00000000"]]
              : result.total <= 19
                ? [["Shield Guardian", "mmShieldGuardian"]]
                : [["Planetar", "mmPlanetar000000"]];
    return names.map(([name, id]) => ({
        _id: foundry.utils.randomID(),
        name,
        uuid: "Compendium.dnd5e.actors24.Actor." + id,
        count: "1"
    }));
}

registerItemMacros({
    identifier: "mmmUncommonKnightlySeed",
    name: "Knightly Seed",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
