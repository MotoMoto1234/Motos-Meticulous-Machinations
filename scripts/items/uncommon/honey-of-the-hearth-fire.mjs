import {itemUse} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {state, cure} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmUncommonHoneyOfTheHearthFire",
    name: "Honey of the Hearth Fire",
    midi: {
        item: itemUse({recipient: true, rollFinished: (w, {target, item}) => cure(target, state(item).uncommon.cure)})
    }
});
