import {itemUse, roll} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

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
