import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmCommonAuroraDust",
    name: "Aurora Dust",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
