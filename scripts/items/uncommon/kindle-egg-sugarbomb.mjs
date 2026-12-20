import {prepareSugarbomb, resolveSugarbomb} from "../shared/sugarbombs.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmUncommonKindleEggSugarbomb",
    name: "Kindle Egg Sugarbomb",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareSugarbomb},
            {pass: "rollFinished", priority: 50, macro: resolveSugarbomb}
        ]
    }
});
