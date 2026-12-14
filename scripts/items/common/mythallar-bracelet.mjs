import {registerSkillAdvantage} from "../../lib/utilities/roll.mjs?mmm=2fbf96c57a942fd1079a";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmCommonMythallarBracelet",
    name: "Mythallar Bracelet",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerSkillAdvantage("ath", "mythallarBead");
