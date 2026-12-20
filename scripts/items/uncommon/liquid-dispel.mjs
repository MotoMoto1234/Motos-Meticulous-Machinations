import {dispelLowLevelSpellEffects} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {itemUse, choose} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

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
