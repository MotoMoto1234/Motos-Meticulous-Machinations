import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmUncommonBookOfClothiersCroquis",
    name: "Book of Clothier's Croquis",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
