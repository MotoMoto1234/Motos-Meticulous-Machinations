import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmRareDraughtOfSlimeCurseCure", name: "Draught of Slime Curse Cure",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Remove Curse"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 3600})}
    ]}
});
