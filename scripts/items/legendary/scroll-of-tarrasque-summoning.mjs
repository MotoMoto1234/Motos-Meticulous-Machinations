import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

import {checkSummonPermission} from "../shared/titan-summons.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTarrasqueSummoning",
    name: "Scroll of Tarrasque Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: checkSummonPermission}
        ]
    }
});
