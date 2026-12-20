import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmRareHiddenHand", name: "Hidden Hand",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Telekinesis"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 86400})}
    ]}
});
