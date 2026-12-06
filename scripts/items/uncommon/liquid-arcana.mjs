import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {choose, mod, roll, state, update, warn} from "../../uncommon-consumables.mjs";

async function itemPreparationSlot(w, p) {
    let {item, name} = p,
        actor = p.target ?? w.actor;

    let cap = state(item).slotCap;
    if (name === "Determine Brew Strength")
        return cap != null ? warn("The brew strength is already set.") : undefined;
    if (!cap) return warn("Determine the brew strength first.");
    let entries = Object.entries(actor.system.spells).filter(
        ([k, s]) => s.value < s.max && Number(s.level ?? k.slice(5)) <= cap
    );
    if (!entries.length) return warn("No eligible expended slot.");
    p.slot = await choose(
        w.actor,
        item.name,
        "Choose a spell slot to restore.",
        entries.map(([k, s]) => [s.label ?? k, k])
    );
    if (!p.slot) return true;
}

async function itemBenefitsSlot(w, p) {
    let {item, name} = p,
        actor = p.target ?? w.actor;

    if (name === "Determine Brew Strength")
        await item.setFlag(mod, "slotCap", await roll("1d4", item.name, w.actor));
    else {
        let slot = actor.system.spells[p.slot];
        if (slot && slot.value < slot.max)
            await update(actor, {["system.spells." + p.slot + ".value"]: slot.value + 1});
    }
}

export {itemBenefitsSlot, itemPreparationSlot};

export let slotActivities = {beforeTargetCheck: itemPreparationSlot, rollFinished: itemBenefitsSlot};

registerItemMacros({
    identifier: "mmmUncommonLiquidArcana",
    name: "Liquid Arcana",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
