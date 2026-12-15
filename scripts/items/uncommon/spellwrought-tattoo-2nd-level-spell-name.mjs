import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=809d70322e7e450942f5";

let prepareInscribe = registerInscription("spellwroughtTattoo2ndLevelSpellName", "8a6f5f655a16d811");

registerItemMacros({
    identifier: "mmmUncommonSpellwroughtTattoo2ndLevelSpellName",
    name: "Spellwrought Tattoo, 2nd level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
