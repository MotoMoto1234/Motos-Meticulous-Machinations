import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {chooseSpell, checkCopy, finishCopy} from "./shared/inscribed-spell.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmRareSpellScrollLevel4SpellName",
    name: "Spell Scroll (Level 4)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 4, false)},
        {pass: "preItemRoll", priority: 51, macro: context => checkCopy(context, 4)},
        {pass: "rollFinished", priority: 50, macro: finishCopy}
    ]}
});
