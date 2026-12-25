import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo4thLevel",
    name: "Spellwrought Tattoo, 4th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 4, true)}
    ]}
});
