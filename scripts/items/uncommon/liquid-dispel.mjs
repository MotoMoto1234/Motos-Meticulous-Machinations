import {dispelLowLevelSpellEffects} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {itemUse, choose} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
