import {itemUse, roll, choose, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {state, update} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

let determineBrewStrengthId = "azgDWpxpHFhsmna3";

async function itemPreparationSlot(w, p) {
    let {item, id} = p,
        actor = p.target ?? w.actor;

    let cap = state(item).slotCap;
    if (id === determineBrewStrengthId)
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
    let {item, id} = p,
        actor = p.target ?? w.actor;

    if (id === determineBrewStrengthId)
        await item.setFlag(mod, "slotCap", await roll("1d4", item.name, w.actor));
    else {
        let slot = actor.system.spells[p.slot];
        if (slot && slot.value < slot.max)
            await update(actor, {["system.spells." + p.slot + ".value"]: slot.value + 1});
    }
}

registerItemMacros({
    identifier: "mmmUncommonLiquidArcana",
    name: "Liquid Arcana",
    midi: {
        item: itemUse({beforeTargetCheck: itemPreparationSlot, rollFinished: itemBenefitsSlot})
    }
});
