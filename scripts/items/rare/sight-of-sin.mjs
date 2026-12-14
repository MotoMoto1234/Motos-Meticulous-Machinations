import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmRareSightOfSin", name: "Sight of Sin",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Detect Magic","See Invisibility"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 600})}
    ]}
});
