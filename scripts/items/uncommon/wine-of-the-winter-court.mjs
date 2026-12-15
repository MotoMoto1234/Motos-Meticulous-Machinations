import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmUncommonWineOfTheWinterCourt",
    name: "Wine of the Winter Court",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
