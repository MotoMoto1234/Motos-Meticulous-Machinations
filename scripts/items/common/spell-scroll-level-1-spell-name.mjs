import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=809d70322e7e450942f5";

let prepareInscribe = registerInscription("spellScrollLevel1SpellName", "993ac9fbf3d5ed5f");

registerItemMacros({
    identifier: "mmmCommonSpellScrollLevel1SpellName",
    name: "Spell Scroll (Level 1)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
