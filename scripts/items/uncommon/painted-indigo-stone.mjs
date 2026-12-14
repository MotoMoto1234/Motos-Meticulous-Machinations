import {stoneActivities} from "../shared/painted-stones.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmUncommonPaintedIndigoStone",
    name: "Painted Indigo Stone",
    midi: {
        item: stoneActivities()
    }
});
