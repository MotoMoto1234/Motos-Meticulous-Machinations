import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=2fbf96c57a942fd1079a";

let prepareInscribe = registerInscription("spellwroughtTattoo3rdLevelSpellName", "dcac51b65573c69e");

registerItemMacros({
    identifier: "mmmUncommonSpellwroughtTattoo3rdLevelSpellName",
    name: "Spellwrought Tattoo, 3rd level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
