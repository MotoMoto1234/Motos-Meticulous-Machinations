import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo5thLevel",
    name: "Spellwrought Tattoo, 5th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, true)}
    ]}
});
