import {prepareMealTrigger, serveMealTrigger} from "../shared/monster-meals.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmRareTongueTwisterTart",
    name: "Tongue Twister Tart (Rare)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
        {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
    ]}
});
