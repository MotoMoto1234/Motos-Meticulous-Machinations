import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareTattoo} from "../uncommon/animated-inks.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmRareAnimatedInks",
    name: "Animated Inks (Rare)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => prepareTattoo(context, 3)}
    ]}
});
