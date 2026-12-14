import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo5thLevel",
    name: "Spellwrought Tattoo, 5th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, true)}
    ]}
});
