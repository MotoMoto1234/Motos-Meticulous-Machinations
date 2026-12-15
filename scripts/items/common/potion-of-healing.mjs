import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmCommonPotionOfHealing",
    name: "Potion of Healing",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
