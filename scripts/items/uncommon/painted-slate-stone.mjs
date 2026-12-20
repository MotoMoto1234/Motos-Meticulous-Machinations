import {stoneActivities} from "../shared/painted-stones.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmUncommonPaintedSlateStone",
    name: "Painted Slate Stone",
    midi: {
        item: stoneActivities()
    }
});
