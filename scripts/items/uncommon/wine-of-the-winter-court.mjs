import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmUncommonWineOfTheWinterCourt",
    name: "Wine of the Winter Court",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
