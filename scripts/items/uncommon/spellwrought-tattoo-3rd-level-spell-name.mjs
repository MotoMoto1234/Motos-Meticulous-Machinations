import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=fcf2b8787cae4e4d8ac9";

let prepareInscribe = registerInscription("spellwroughtTattoo3rdLevelSpellName", "dcac51b65573c69e");

registerItemMacros({
    identifier: "mmmUncommonSpellwroughtTattoo3rdLevelSpellName",
    name: "Spellwrought Tattoo, 3rd level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
