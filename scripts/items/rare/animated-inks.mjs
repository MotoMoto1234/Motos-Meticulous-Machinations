import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareTattoo} from "../uncommon/animated-inks.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmRareAnimatedInks",
    name: "Animated Inks (Rare)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => prepareTattoo(context, 3)}
    ]}
});
