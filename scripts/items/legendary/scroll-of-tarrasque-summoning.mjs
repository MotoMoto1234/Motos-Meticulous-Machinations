import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

import {checkSummonPermission} from "../shared/titan-summons.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTarrasqueSummoning",
    name: "Scroll of Tarrasque Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: checkSummonPermission}
        ]
    }
});
