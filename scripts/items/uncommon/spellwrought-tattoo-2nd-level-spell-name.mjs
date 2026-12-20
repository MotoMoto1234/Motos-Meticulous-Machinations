import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerInscription} from "../../lib/utilities/inscription.mjs?mmm=c2c558221e75cd487e16";

let prepareInscribe = registerInscription("spellwroughtTattoo2ndLevelSpellName", "8a6f5f655a16d811");

registerItemMacros({
    identifier: "mmmUncommonSpellwroughtTattoo2ndLevelSpellName",
    name: "Spellwrought Tattoo, 2nd level",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareInscribe}
    ]}
});
