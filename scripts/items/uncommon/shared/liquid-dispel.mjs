import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../../uncommon-consumables.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {choose, remove} from "../../../uncommon-consumables.mjs";

async function itemBenefitsDispel(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;
    await dispel(actor, item);
}

async function dispel(actor, item) {
    for (let e of actor.effects.filter((e) => !e.disabled && !e.transfer && e.origin)) {
        let origin = await fromUuid(e.origin);
        let source = origin?.documentName === "Item" ? origin : origin?.item;
        let level =
            e.flags?.dnd5e?.spellLevel ??
            e.flags?.["midi-qol"]?.castData?.castLevel ??
            e.flags?.["chris-premades"]?.castData?.castLevel;
        if (source?.type !== "spell" || source.system.level > 3) continue;
        if (level == null && source.system.level > 0) {
            let answer = await choose(actor, item.name, "Was " + e.name + " cast at level 3 or lower?", [
                ["End effect", "yes"],
                ["Keep effect", "no"]
            ]);
            if (answer !== "yes") continue;
        } else if (Number(level) > 3) continue;
        if (actor.effects.has(e.id)) await remove(e);
    }
}

export {dispel, itemBenefitsDispel};

export let dispelActivities = {rollFinished: itemBenefitsDispel};

registerItemMacros({
    identifier: "mmmUncommonLiquidDispel",
    name: "Liquid Dispel",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
