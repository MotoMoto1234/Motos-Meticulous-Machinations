import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {cancelOpposingPhilters} from "../shared/opposing-philters.mjs?mmm=c2c558221e75cd487e16";

let cancel = context => cancelOpposingPhilters(context, "Philter of Boundless Joy");

function preventBonus({workflow}) {
    if (workflow.activity.activation.type !== "bonus") return;
    ui.notifications.warn("Philter of Deep Despair prevents Bonus Actions.");
    return true;
}

registerItemMacros({
    identifier: "mmmRarePhilterOfDeepDespairEffect", name: "Philter of Deep Despair",
    effect: [{pass: "created", priority: 50, macro: cancel}, {pass: "actorCreated", priority: 50, macro: cancel}],
    midi: {actor: [{pass: "preItemRoll", priority: 10, macro: preventBonus}]}
});
