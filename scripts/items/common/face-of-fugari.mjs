import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {registerSkillAdvantage} from "../../lib/utilities/roll.mjs?mmm=c2c558221e75cd487e16";

registerSkillAdvantage("itm", "fugari");

registerItemMacros({
    identifier: "mmmCommonFaceOfFugari",
    name: "Face of Fugari",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
