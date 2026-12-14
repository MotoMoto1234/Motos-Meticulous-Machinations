import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=2fbf96c57a942fd1079a";

let prepareInscribe = registerInscription("spellScrollLevel1SpellName", "993ac9fbf3d5ed5f");

registerItemMacros({
    identifier: "mmmCommonSpellScrollLevel1SpellName",
    name: "Spell Scroll (Level 1)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
