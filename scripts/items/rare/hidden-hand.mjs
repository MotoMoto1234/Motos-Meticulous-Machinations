import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmRareHiddenHand", name: "Hidden Hand",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Telekinesis"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 86400})}
    ]}
});
