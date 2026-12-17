import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=fcf2b8787cae4e4d8ac9";

let prepareInscribe = registerInscription("spellwroughtTattoo2ndLevelSpellName", "8a6f5f655a16d811");

registerItemMacros({
    identifier: "mmmUncommonSpellwroughtTattoo2ndLevelSpellName",
    name: "Spellwrought Tattoo, 2nd level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
