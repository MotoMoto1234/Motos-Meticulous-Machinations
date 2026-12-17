import {stoneActivities} from "../shared/painted-stones.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmUncommonPaintedSlateStone",
    name: "Painted Slate Stone",
    midi: {
        item: stoneActivities()
    }
});
