import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=e2c636f045d744196ea5";

let prepareInscribe = registerInscription("spellScrollLevel3SpellName", "cf4a5d3c45e100c7");

registerItemMacros({
    identifier: "mmmUncommonSpellScrollLevel3SpellName",
    name: "Spell Scroll (Level 3)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
