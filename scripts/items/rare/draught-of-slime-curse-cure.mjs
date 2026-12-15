import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmRareDraughtOfSlimeCurseCure", name: "Draught of Slime Curse Cure",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => preparePotionSpells(context, ["Remove Curse"])},
        {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 3600})}
    ]}
});
