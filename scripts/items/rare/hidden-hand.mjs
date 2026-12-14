import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmRareHiddenHand", name: "Hidden Hand",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Telekinesis"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 86400})}
    ]}
});
