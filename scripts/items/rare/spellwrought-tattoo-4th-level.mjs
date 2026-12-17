import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo4thLevel",
    name: "Spellwrought Tattoo, 4th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 4, true)}
    ]}
});
