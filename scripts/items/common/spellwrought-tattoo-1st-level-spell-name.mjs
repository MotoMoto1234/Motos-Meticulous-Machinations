import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=fcf2b8787cae4e4d8ac9";

let prepareInscribe = registerInscription("spellwroughtTattoo1stLevelSpellName", "43d6e312148b1b3c");

registerItemMacros({
    identifier: "mmmCommonSpellwroughtTattoo1stLevelSpellName",
    name: "Spellwrought Tattoo, 1st level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
