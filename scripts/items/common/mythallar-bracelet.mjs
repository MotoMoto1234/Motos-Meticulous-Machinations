import {registerSkillAdvantage} from "../../lib/utilities/roll.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmCommonMythallarBracelet",
    name: "Mythallar Bracelet",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerSkillAdvantage("ath", "mythallarBead");
