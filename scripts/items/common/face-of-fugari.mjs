import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {registerSkillAdvantage} from "../../lib/utilities/roll.mjs?mmm=e2c636f045d744196ea5";

registerSkillAdvantage("itm", "fugari");

registerItemMacros({
    identifier: "mmmCommonFaceOfFugari",
    name: "Face of Fugari",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
