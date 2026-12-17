import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=fcf2b8787cae4e4d8ac9";

let prepareInscribe = registerInscription("spellScrollLevel2SpellName", "6ff44d771f7757b7");

registerItemMacros({
    identifier: "mmmUncommonSpellScrollLevel2SpellName",
    name: "Spell Scroll (Level 2)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
