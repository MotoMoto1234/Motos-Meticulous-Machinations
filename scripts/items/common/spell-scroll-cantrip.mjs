import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=2fbf96c57a942fd1079a";

let prepareInscribe = registerInscription("spellScrollCantrip", "a4fdfd1d39097d64");

registerItemMacros({
    identifier: "mmmCommonSpellScrollCantrip",
    name: "Spell Scroll (Cantrip)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
