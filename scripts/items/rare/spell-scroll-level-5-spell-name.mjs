import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {chooseSpell, checkCopy, finishCopy} from "./shared/inscribed-spell.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmRareSpellScrollLevel5SpellName",
    name: "Spell Scroll (Level 5)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, false)},
        {pass: "preItemRoll", priority: 51, macro: context => checkCopy(context, 5)},
        {pass: "rollFinished", priority: 50, macro: finishCopy}
    ]}
});
