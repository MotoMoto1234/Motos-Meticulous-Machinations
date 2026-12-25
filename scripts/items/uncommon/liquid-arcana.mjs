import {itemUse, roll, choose, warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {state, update} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

let determineBrewStrengthId = "azgDWpxpHFhsmna3";

async function itemPreparationSlot(w, p) {
    let {item, id} = p,
        actor = p.target ?? w.actor;

    let cap = state(item).slotCap;
    if (id === determineBrewStrengthId)
        return cap != null ? warn("The brew strength is already set.") : undefined;
    if (!cap) return warn("Determine the brew strength first.");
    let entries = Object.entries(actor.system.spells ?? {})
        .filter(([, slot]) => slot.value < slot.max && slot.level >= 1 && slot.level <= cap)
        .map(([key, slot]) => ({key, level: slot.level, label: slot.label ?? key}));
    if (!entries.length) return warn("No eligible expended slot.");
    let choice = await choose(
        w.actor,
        item.name,
        "Choose a spell slot to restore.",
        entries.map(({key, label, level}) => [key === "pact" ? `Pact Magic (Level ${level})` : label, key])
    );
    p.slot = entries.find(({key}) => key === choice);
    if (!p.slot) return true;
}

async function itemBenefitsSlot(w, p) {
    let {item, id} = p,
        actor = p.target ?? w.actor;

    if (id === determineBrewStrengthId)
        await item.setFlag(mod, "slotCap", await roll("1d4", item.name, w.actor));
    else {
        let {key, level} = p.slot;
        let slot = actor.system.spells[key];
        if (slot?.level === level && slot.value < slot.max)
            await update(actor, {[`system.spells.${key}.value`]: slot.value + 1});
    }
}

registerItemMacros({
    identifier: "mmmUncommonLiquidArcana",
    name: "Liquid Arcana",
    midi: {
        item: itemUse({beforeTargetCheck: itemPreparationSlot, rollFinished: itemBenefitsSlot})
    }
});
