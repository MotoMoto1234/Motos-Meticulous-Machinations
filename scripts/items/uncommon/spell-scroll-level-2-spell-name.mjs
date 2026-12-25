import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=4f20b322f76d35425579";

let prepareInscribe = registerInscription("spellScrollLevel2SpellName", "6ff44d771f7757b7");

registerItemMacros({
    identifier: "mmmUncommonSpellScrollLevel2SpellName",
    name: "Spell Scroll (Level 2)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
