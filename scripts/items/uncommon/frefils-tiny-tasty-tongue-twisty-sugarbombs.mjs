import {prepareSugarbomb, resolveSugarbomb} from "../shared/sugarbombs.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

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
