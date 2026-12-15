import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmCommonBottledSlime",
    name: "Bottled Slime",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSingleSummon}
    ]}
});
