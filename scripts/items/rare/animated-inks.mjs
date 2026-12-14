import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareTattoo} from "../uncommon/animated-inks.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmRareAnimatedInks",
    name: "Animated Inks (Rare)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => prepareTattoo(context, 3)}
    ]}
});
