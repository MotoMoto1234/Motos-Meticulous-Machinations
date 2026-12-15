import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo4thLevel",
    name: "Spellwrought Tattoo, 4th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 4, true)}
    ]}
});
