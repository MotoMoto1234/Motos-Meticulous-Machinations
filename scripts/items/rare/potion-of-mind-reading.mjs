import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmRarePotionOfMindReading", name: "Potion of Mind Reading",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Detect Thoughts"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 600, dc: 13})}
    ]}
});
