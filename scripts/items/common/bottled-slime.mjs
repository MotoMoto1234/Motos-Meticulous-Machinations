import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmCommonBottledSlime",
    name: "Bottled Slime",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSingleSummon}
    ]}
});
