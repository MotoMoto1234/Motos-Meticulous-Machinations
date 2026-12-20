import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=c2c558221e75cd487e16";

let prepareInscribe = registerInscription("spellScrollCantrip", "a4fdfd1d39097d64");

registerItemMacros({
    identifier: "mmmCommonSpellScrollCantrip",
    name: "Spell Scroll (Cantrip)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
