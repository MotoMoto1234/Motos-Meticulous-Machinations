import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerSkillAdvantage} from "../../lib/utilities/roll.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerSkillAdvantage("itm", "fugari");

registerItemMacros({
    identifier: "mmmCommonFaceOfFugari",
    name: "Face of Fugari",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
