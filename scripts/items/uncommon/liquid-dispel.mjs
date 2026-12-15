import {dispelLowLevelSpellEffects} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {itemUse, choose} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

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
