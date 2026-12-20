import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo5thLevel",
    name: "Spellwrought Tattoo, 5th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, true)}
    ]}
});
