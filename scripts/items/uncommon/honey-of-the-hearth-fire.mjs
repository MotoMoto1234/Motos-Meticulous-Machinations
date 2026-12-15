import {itemUse} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {state, cure} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmUncommonHoneyOfTheHearthFire",
    name: "Honey of the Hearth Fire",
    midi: {
        item: itemUse({recipient: true, rollFinished: (w, {target, item}) => cure(target, state(item).uncommon.cure)})
    }
});
