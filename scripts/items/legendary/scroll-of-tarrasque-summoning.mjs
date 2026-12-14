import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

import {checkSummonPermission} from "../shared/titan-summons.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTarrasqueSummoning",
    name: "Scroll of Tarrasque Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: checkSummonPermission}
        ]
    }
});
