import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=4f20b322f76d35425579";

let prepareInscribe = registerInscription("spellwroughtTattoo3rdLevelSpellName", "dcac51b65573c69e");

registerItemMacros({
    identifier: "mmmUncommonSpellwroughtTattoo3rdLevelSpellName",
    name: "Spellwrought Tattoo, 3rd level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
