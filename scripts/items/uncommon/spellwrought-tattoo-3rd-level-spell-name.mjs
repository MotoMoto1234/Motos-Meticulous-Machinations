import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=809d70322e7e450942f5";

let prepareInscribe = registerInscription("spellwroughtTattoo3rdLevelSpellName", "dcac51b65573c69e");

registerItemMacros({
    identifier: "mmmUncommonSpellwroughtTattoo3rdLevelSpellName",
    name: "Spellwrought Tattoo, 3rd level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
