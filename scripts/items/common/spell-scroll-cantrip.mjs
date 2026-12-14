import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=24370fded662eafe645f";

let prepareInscribe = registerInscription("spellScrollCantrip", "a4fdfd1d39097d64");

registerItemMacros({
    identifier: "mmmCommonSpellScrollCantrip",
    name: "Spell Scroll (Cantrip)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
