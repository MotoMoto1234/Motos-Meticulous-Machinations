import {prepareSugarbomb, resolveSugarbomb} from "../shared/sugarbombs.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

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
