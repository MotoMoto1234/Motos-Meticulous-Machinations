import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmUncommonBookOfClothiersCroquis",
    name: "Book of Clothier's Croquis",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
