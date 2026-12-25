import {itemUse} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {state, cure} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmUncommonHoneyOfTheHearthFire",
    name: "Honey of the Hearth Fire",
    midi: {
        item: itemUse({recipient: true, rollFinished: (w, {target, item}) => cure(target, state(item).uncommon.cure)})
    }
});
