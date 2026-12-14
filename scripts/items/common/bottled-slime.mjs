import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmCommonBottledSlime",
    name: "Bottled Slime",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSingleSummon}
    ]}
});
