import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=fcf2b8787cae4e4d8ac9";

let prepareInscribe = registerInscription("spellScrollLevel3SpellName", "cf4a5d3c45e100c7");

registerItemMacros({
    identifier: "mmmUncommonSpellScrollLevel3SpellName",
    name: "Spell Scroll (Level 3)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
