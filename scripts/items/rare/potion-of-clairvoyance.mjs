import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmRarePotionOfClairvoyance", name: "Potion of Clairvoyance",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Clairvoyance"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 600})}
    ]}
});
