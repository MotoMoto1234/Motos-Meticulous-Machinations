import {itemUse, roll} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function itemBenefitsCandle(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;
    await effect(actor, item, item.name, 60 * (await roll("1d4+3", item.name, actor)), {statuses: ["invisible"]});
}

registerItemMacros({
    identifier: "mmmUncommonBaffledCandle",
    name: "Baffled Candle",
    midi: {
        item: itemUse({rollFinished: itemBenefitsCandle})
    }
});
