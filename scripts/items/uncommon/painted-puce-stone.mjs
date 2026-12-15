import {stoneActivities} from "../shared/painted-stones.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmUncommonPaintedPuceStone",
    name: "Painted Puce Stone",
    midi: {
        item: stoneActivities()
    }
});
