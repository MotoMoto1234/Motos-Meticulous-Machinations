import {stoneActivities} from "../shared/painted-stones.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmUncommonPaintedPuceStone",
    name: "Painted Puce Stone",
    midi: {
        item: stoneActivities()
    }
});
