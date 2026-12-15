import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {prepareTattoo} from "../uncommon/animated-inks.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmRareAnimatedInks",
    name: "Animated Inks (Rare)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => prepareTattoo(context, 3)}
    ]}
});
