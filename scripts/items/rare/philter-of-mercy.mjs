import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {cancelOpposingPhilters} from "../shared/opposing-philters.mjs?mmm=c2c558221e75cd487e16";

let cancel = context => cancelOpposingPhilters(context, "Philter of Righteous Anger");

registerItemMacros({
    identifier: "mmmRarePhilterOfMercyEffect", name: "Philter of Mercy",
    effect: [{pass: "created", priority: 50, macro: cancel}, {pass: "actorCreated", priority: 50, macro: cancel}]
});
