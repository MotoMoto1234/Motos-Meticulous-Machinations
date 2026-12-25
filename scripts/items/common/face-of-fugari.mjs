import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {registerSkillAdvantage} from "../../lib/utilities/roll.mjs?mmm=4f20b322f76d35425579";

registerSkillAdvantage("itm", "fugari");

registerItemMacros({
    identifier: "mmmCommonFaceOfFugari",
    name: "Face of Fugari",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
