import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmCommonPotionOfHealing",
    name: "Potion of Healing",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
