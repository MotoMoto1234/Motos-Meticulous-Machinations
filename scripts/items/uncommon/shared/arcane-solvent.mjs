import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../../uncommon-consumables.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {selectDocument, update} from "../../../uncommon-consumables.mjs";

async function prepareGear(r, p, w, item, target) {
    let attune = r.gear === "attune";
    p.gear = await selectDocument(
        w.actor,
        item,
        "Choose the affected item.",
        target.items.filter((i) =>
            attune ? Number(i.system.attunement) > 0 && !i.system.attuned : i.system.attuned
        )
    );
    if (!p.gear) return true;
}

async function resolveGear(p, r) {
    await update(p.gear, {"system.attuned": r.gear === "attune"});
}

export {prepareGear, resolveGear};

registerItemMacros({
    identifier: "mmmUncommonArcaneSolvent",
    name: "Arcane Solvent",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
