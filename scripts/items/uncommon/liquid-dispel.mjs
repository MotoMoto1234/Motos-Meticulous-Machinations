import {dispelLowLevelSpellEffects} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {itemUse, choose} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function itemBenefitsDispel(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;
    await dispelLowLevelSpellEffects(actor, item, choose);
}

registerItemMacros({
    identifier: "mmmUncommonLiquidDispel",
    name: "Liquid Dispel",
    midi: {
        item: itemUse({rollFinished: itemBenefitsDispel})
    }
});
