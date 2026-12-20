import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmCommonAuroraDust",
    name: "Aurora Dust",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
