import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo5thLevel",
    name: "Spellwrought Tattoo, 5th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, true)}
    ]}
});
