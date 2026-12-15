import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";

let coats = new WeakMap();

export async function checkCoating({workflow}) {
    if (requireRecipient({workflow})) return true;
    let size = workflow.targets.first().actor.system.traits.size;
    let extra = {lg: 1, huge: 2, grg: 3}[size] ?? 0;
    if (workflow.item.system.quantity < extra + 1) {
        ui.notifications.warn("This creature needs " + (extra + 1) + " vials in the stack.");
        return true;
    }
    coats.set(workflow, {extra, quantity: workflow.item.system.quantity});
}

export async function spendExtraVials({workflow}) {
    let coat = coats.get(workflow);
    coats.delete(workflow);
    if (!coat?.extra || workflow.aborted) return;
    let oil = workflow.actor.items.get(workflow.item.id);
    if (!oil || oil.system.quantity !== coat.quantity - 1) return;
    if (oil.system.quantity > coat.extra) await chrisPremades.utils.genericUtils.update(oil, {"system.quantity": oil.system.quantity - coat.extra});
    else await chrisPremades.utils.genericUtils.remove(oil);
}

registerItemMacros({
    identifier: "mmmRareOilOfEtherealness", name: "Oil of Etherealness",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: checkCoating}, {pass: "rollFinished", priority: 50, macro: spendExtraVials}]}
});
