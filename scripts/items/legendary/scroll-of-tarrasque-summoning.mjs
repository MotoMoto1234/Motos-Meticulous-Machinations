import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

import {checkSummonPermission} from "../shared/titan-summons.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTarrasqueSummoning",
    name: "Scroll of Tarrasque Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: checkSummonPermission}
        ]
    }
});
