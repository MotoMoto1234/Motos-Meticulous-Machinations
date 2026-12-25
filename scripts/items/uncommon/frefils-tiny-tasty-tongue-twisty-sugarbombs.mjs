import {prepareSugarbomb, resolveSugarbomb} from "../shared/sugarbombs.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmUncommonFrefilsTinyTastyTongueTwistySugarbombs",
    name: "Frefil's Tiny Tasty Tongue Twisty Sugarbombs",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareSugarbomb},
            {pass: "rollFinished", priority: 50, macro: resolveSugarbomb}
        ]
    }
});
