import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {cancelOpposingPhilters} from "../shared/opposing-philters.mjs?mmm=e2c636f045d744196ea5";

let cancel = context => cancelOpposingPhilters(context, "Philter of Righteous Anger");

registerItemMacros({
    identifier: "mmmRarePhilterOfMercyEffect", name: "Philter of Mercy",
    effect: [{pass: "created", priority: 50, macro: cancel}, {pass: "actorCreated", priority: 50, macro: cancel}]
});
