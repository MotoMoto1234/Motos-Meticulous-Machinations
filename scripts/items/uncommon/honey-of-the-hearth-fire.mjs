import {itemUse} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {state, cure} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmUncommonHoneyOfTheHearthFire",
    name: "Honey of the Hearth Fire",
    midi: {
        item: itemUse({recipient: true, rollFinished: (w, {target, item}) => cure(target, state(item).uncommon.cure)})
    }
});
