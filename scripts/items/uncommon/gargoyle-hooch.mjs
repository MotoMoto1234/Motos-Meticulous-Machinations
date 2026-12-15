import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmUncommonGargoyleHooch",
    name: "Gargoyle Hooch",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
