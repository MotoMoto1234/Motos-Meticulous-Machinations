import {checkStock} from "../../lib/utilities/stock.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmUncommonWaterskinOfVoices",
    name: "Waterskin of Voices",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
