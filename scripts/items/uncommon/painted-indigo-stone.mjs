import {prepareStoneTrigger, resolveStoneTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

registerItemMacros({
    identifier: "mmmUncommonPaintedIndigoStone",
    name: "Painted Indigo Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareStoneTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveStoneTrigger}
        ]
    }
});
