import {dispelLowLevelSpellEffects} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {itemUse, choose} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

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
