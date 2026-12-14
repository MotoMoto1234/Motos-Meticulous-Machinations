import {stoneActivities} from "../shared/painted-stones.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmUncommonPaintedSlateStone",
    name: "Painted Slate Stone",
    midi: {
        item: stoneActivities()
    }
});
