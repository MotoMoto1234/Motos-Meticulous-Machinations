import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=809d70322e7e450942f5";

let prepareInscribe = registerInscription("spellwroughtTattoo1stLevelSpellName", "43d6e312148b1b3c");

registerItemMacros({
    identifier: "mmmCommonSpellwroughtTattoo1stLevelSpellName",
    name: "Spellwrought Tattoo, 1st level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
