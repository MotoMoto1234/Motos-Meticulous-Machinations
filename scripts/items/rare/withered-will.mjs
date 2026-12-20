import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {grantConsumableAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    await grantConsumableAction(actor, workflow.item, foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].vapor));
}

registerItemMacros({
    identifier: "mmmRareWitheredWill",
    name: "Withered Will",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});

async function recharge({trigger}) {
    let item = trigger.entity;
    if (!item.system.uses.spent) return;
    let roll = await new Roll("1d6").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: item.actor}), flavor: item.name + " · recharge on 4–6"});
    if (roll.total >= 4) await chrisPremades.utils.genericUtils.update(item, {"system.uses.spent": 0});
}

function blockReaction({workflow}) {
    if (!workflow.activity.activation.type?.startsWith("reaction")) return;
    ui.notifications.warn("Withering vapor prevents reactions.");
    return true;
}

registerItemMacros({identifier: "mmmRareWitheringVapor", name: "Withering Vapor", combat: [{pass: "turnStart", priority: 50, macro: recharge}]});
registerItemMacros({identifier: "mmmRareWitheringVaporEffect", name: "Withering Vapor", midi: {actor: [{pass: "preItemRoll", priority: 10, macro: blockReaction}]}});
