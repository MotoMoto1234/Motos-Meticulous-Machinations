import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=e2c636f045d744196ea5";

let prepareInscribe = registerInscription("spellwroughtTattooCantrip", "95801a44dad646c2");

registerItemMacros({
    identifier: "mmmCommonSpellwroughtTattooCantrip",
    name: "Spellwrought Tattoo, Cantrip",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
