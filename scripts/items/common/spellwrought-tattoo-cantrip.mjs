import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=fcf2b8787cae4e4d8ac9";

let prepareInscribe = registerInscription("spellwroughtTattooCantrip", "95801a44dad646c2");

registerItemMacros({
    identifier: "mmmCommonSpellwroughtTattooCantrip",
    name: "Spellwrought Tattoo, Cantrip",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
