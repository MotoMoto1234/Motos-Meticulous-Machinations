import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmRarePotionOfMindReading", name: "Potion of Mind Reading",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Detect Thoughts"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 600, dc: 13})}
    ]}
});
