import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmUncommonBookOfClothiersCroquis",
    name: "Book of Clothier's Croquis",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
