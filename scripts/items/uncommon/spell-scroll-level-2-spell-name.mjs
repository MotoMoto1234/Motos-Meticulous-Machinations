import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=e2c636f045d744196ea5";

let prepareInscribe = registerInscription("spellScrollLevel2SpellName", "6ff44d771f7757b7");

registerItemMacros({
    identifier: "mmmUncommonSpellScrollLevel2SpellName",
    name: "Spell Scroll (Level 2)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
