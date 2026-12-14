import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=24370fded662eafe645f";

let prepareInscribe = registerInscription("spellwroughtTattoo1stLevelSpellName", "43d6e312148b1b3c");

registerItemMacros({
    identifier: "mmmCommonSpellwroughtTattoo1stLevelSpellName",
    name: "Spellwrought Tattoo, 1st level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
