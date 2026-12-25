import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmUncommonGargoyleHooch",
    name: "Gargoyle Hooch",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
