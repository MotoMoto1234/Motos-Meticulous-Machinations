import {itemUse} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state, cure} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmUncommonHoneyOfTheHearthFire",
    name: "Honey of the Hearth Fire",
    midi: {
        item: itemUse({recipient: true, rollFinished: (w, {target, item}) => cure(target, state(item).uncommon.cure)})
    }
});
