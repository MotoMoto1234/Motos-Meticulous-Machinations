import {prepareSugarbomb, resolveSugarbomb} from "../shared/sugarbombs.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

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
