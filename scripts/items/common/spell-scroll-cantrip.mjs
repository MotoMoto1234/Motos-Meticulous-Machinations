import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=fcf2b8787cae4e4d8ac9";

let prepareInscribe = registerInscription("spellScrollCantrip", "a4fdfd1d39097d64");

registerItemMacros({
    identifier: "mmmCommonSpellScrollCantrip",
    name: "Spell Scroll (Cantrip)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
