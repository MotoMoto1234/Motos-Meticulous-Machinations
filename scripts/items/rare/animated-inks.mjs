import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareTattoo} from "../uncommon/animated-inks.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmRareAnimatedInks",
    name: "Animated Inks (Rare)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => prepareTattoo(context, 3)}
    ]}
});
