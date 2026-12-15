import {stoneActivities} from "../shared/painted-stones.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmUncommonPaintedIndigoStone",
    name: "Painted Indigo Stone",
    midi: {
        item: stoneActivities()
    }
});
