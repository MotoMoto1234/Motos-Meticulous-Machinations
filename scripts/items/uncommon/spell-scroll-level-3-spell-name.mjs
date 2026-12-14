import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=24370fded662eafe645f";

let prepareInscribe = registerInscription("spellScrollLevel3SpellName", "cf4a5d3c45e100c7");

registerItemMacros({
    identifier: "mmmUncommonSpellScrollLevel3SpellName",
    name: "Spell Scroll (Level 3)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
