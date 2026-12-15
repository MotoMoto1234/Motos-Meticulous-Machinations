import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let checked = new WeakSet();

function checkOrigin({workflow}) {
    if (workflow.activity.id === "saveHornOfBlasII" && !workflow.token?.document) {
        ui.notifications.warn("Use the horn from its wielder’s token so a backfire can reach them.");
        return true;
    }
}

async function backfire({workflow}) {
    if (workflow.aborted || workflow.activity.id !== "saveHornOfBlasII" || checked.has(workflow)) return;
    checked.add(workflow);
    let result = await new Roll("1d100").evaluate();
    await result.toMessage({speaker: ChatMessage.getSpeaker({actor: workflow.actor}), flavor: "Horn of Blasting · explodes on 1–20"});
    if (result.total > 20) return;
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item) return;
    let activity = item.system.activities.get("S7euJ57FNJsjC1XT");
    await chrisPremades.utils.workflowUtils.completeActivityUse(activity, {consume: false, midiOptions: {
        targetUuids: [workflow.token.document.uuid], workflowOptions: {targetConfirmation: "none", allowIncapacitated: true}
    }}, {configure: false});
    if (item.system.quantity > 1) await chrisPremades.utils.genericUtils.update(item, {"system.quantity": item.system.quantity - 1});
    else await chrisPremades.utils.genericUtils.remove(item);
}

registerItemMacros({
    identifier: "mmmRareHornOfBlasting", name: "Horn of Blasting",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: checkOrigin}, {pass: "rollFinished", priority: 50, macro: backfire}]}
});
