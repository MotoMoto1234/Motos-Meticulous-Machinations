import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {checkSummonPermission} from "../shared/titan-summons.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTarrasqueSummoning",
    name: "Scroll of Tarrasque Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: checkSummonPermission}
        ]
    }
});
