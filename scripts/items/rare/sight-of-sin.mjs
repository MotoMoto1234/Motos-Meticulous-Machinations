import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmRareSightOfSin", name: "Sight of Sin",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Detect Magic","See Invisibility"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 600})}
    ]}
});
