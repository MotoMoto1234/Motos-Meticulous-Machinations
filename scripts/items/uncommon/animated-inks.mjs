import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, pick, state, update, warn} from "../shared/consumable-activity.mjs";

export function registerAnimatedInksItemUpdate(primaryGM, state, linkedSummons, remove, update, mod) {
    Hooks.on("updateItem", async (item, changes) => {
        if (primaryGM() && state(item).common?.ink && changes.system?.attuned === false) {
            for (let summon of linkedSummons(item)) await remove(summon);
            await update(item, {
                ["flags." + mod + ".boundUncommon"]: false,
                "system.uses.spent": 1,
                ["flags." + mod + ".inkLost"]: true
            });
        }
    });
}

export async function checkInkRecharge(item) {
    if (!item.system.attuned) return warn("The tattoo requires attunement.");
    if (state(item).rechargeAt > game.time.worldTime)
        return warn("Three days must pass before animating the tattoo again.");
    if (item.system.uses.spent && state(item).rechargeAt != null)
        await update(item, {"system.uses.spent": 0, ["flags." + mod + ".-=placedSummon"]: null});
}

export async function chooseInkCreature(w, item) {
    if (!item.system.attuned) return warn("Attune to the tattoo before choosing a creature.");
    let eligible = (a) => a.type === "npc" && a.system?.details?.cr != null && Number(a.system.details.cr) <= 1;
    let options = game.actors.filter(eligible).map((a) => [a.name + " · World", a.uuid]);
    for (let pack of game.packs.filter((p) => p.visible && p.documentName === "Actor")) {
        let index = await pack.getIndex({fields: ["system.details.cr"]});
        for (let a of index.filter(eligible))
            options.push([a.name + " · " + pack.title, a.uuid ?? pack.getUuid(a._id)]);
    }
    if (!options.length) return warn("No accessible NPC of CR 1 or lower.");
    let uuid = await pick(
        w,
        "Choose the tattoo creature.",
        options.sort((a, b) => a[0].localeCompare(b[0]))
    );
    let actor = uuid && (await fromUuid(uuid));
    if (!actor || !eligible(actor)) return true;
    return [{_id: foundry.utils.randomID(), name: actor.name, count: "1", uuid}];
}

registerItemMacros({
    identifier: "mmmUncommonAnimatedInks",
    name: "Animated Inks",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
