import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {chooseSpell, checkCopy, finishCopy} from "./shared/inscribed-spell.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmRareSpellScrollLevel5SpellName",
    name: "Spell Scroll (Level 5)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => chooseSpell(context, 5, false)},
        {pass: "preItemRoll", priority: 51, macro: context => checkCopy(context, 5)},
        {pass: "rollFinished", priority: 50, macro: finishCopy}
    ]}
});
