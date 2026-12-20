import {stoneActivities} from "../shared/painted-stones.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmUncommonPaintedIndigoStone",
    name: "Painted Indigo Stone",
    midi: {
        item: stoneActivities()
    }
});
