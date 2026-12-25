import {checkStock} from "../../lib/utilities/stock.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmUncommonPaperBird",
    name: "Paper Bird",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
