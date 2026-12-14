import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=24370fded662eafe645f";

let prepareInscribe = registerInscription("spellScrollLevel2SpellName", "6ff44d771f7757b7");

registerItemMacros({
    identifier: "mmmUncommonSpellScrollLevel2SpellName",
    name: "Spell Scroll (Level 2)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
