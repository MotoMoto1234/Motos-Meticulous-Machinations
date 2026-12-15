import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmRareHiddenHand", name: "Hidden Hand",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Telekinesis"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 86400})}
    ]}
});
