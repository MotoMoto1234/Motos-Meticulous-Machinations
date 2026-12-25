import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmCommonAuroraDust",
    name: "Aurora Dust",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
