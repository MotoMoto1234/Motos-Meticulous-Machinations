import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {chooseSpell} from "./shared/inscribed-spell.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmRareSpellwroughtTattoo4thLevel",
    name: "Spellwrought Tattoo, 4th level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 4, true)}
    ]}
});
