import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {cancelOpposingPhilters} from "../shared/opposing-philters.mjs?mmm=24370fded662eafe645f";

let cancel = context => cancelOpposingPhilters(context, "Philter of Righteous Anger");

registerItemMacros({
    identifier: "mmmRarePhilterOfMercyEffect", name: "Philter of Mercy",
    effect: [{pass: "created", priority: 50, macro: cancel}, {pass: "actorCreated", priority: 50, macro: cancel}]
});
