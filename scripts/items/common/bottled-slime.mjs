import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmCommonBottledSlime",
    name: "Bottled Slime",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSingleSummon}
    ]}
});
