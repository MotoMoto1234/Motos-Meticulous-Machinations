import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=809d70322e7e450942f5";

let prepareInscribe = registerInscription("spellwroughtTattooCantrip", "95801a44dad646c2");

registerItemMacros({
    identifier: "mmmCommonSpellwroughtTattooCantrip",
    name: "Spellwrought Tattoo, Cantrip",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
