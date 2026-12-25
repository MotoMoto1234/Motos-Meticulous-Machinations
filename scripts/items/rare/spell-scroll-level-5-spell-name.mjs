import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {chooseSpell, checkCopy, finishCopy} from "./shared/inscribed-spell.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmRareSpellScrollLevel5SpellName",
    name: "Spell Scroll (Level 5)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, false)},
        {pass: "preItemRoll", priority: 51, macro: context => checkCopy(context, 5)},
        {pass: "rollFinished", priority: 50, macro: finishCopy}
    ]}
});
