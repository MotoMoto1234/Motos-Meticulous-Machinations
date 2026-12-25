import {stoneActivities} from "../shared/painted-stones.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmUncommonPaintedPuceStone",
    name: "Painted Puce Stone",
    midi: {
        item: stoneActivities()
    }
});
