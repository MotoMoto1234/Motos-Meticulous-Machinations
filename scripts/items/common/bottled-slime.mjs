import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmCommonBottledSlime",
    name: "Bottled Slime",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSingleSummon}
    ]}
});
