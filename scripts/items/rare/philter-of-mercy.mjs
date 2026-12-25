import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {cancelOpposingPhilters} from "../shared/opposing-philters.mjs?mmm=4f20b322f76d35425579";

let cancel = context => cancelOpposingPhilters(context, "Philter of Righteous Anger");

registerItemMacros({
    identifier: "mmmRarePhilterOfMercyEffect", name: "Philter of Mercy",
    effect: [{pass: "created", priority: 50, macro: cancel}, {pass: "actorCreated", priority: 50, macro: cancel}]
});
