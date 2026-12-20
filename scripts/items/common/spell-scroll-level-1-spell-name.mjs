import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=c2c558221e75cd487e16";

let prepareInscribe = registerInscription("spellScrollLevel1SpellName", "993ac9fbf3d5ed5f");

registerItemMacros({
    identifier: "mmmCommonSpellScrollLevel1SpellName",
    name: "Spell Scroll (Level 1)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
