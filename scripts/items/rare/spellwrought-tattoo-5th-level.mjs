import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo5thLevel",
    name: "Spellwrought Tattoo, 5th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, true)}
    ]}
});
