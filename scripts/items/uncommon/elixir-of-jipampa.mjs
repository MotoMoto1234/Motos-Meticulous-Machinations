import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {grantDrinkerAction, checkGrantedAction, endGrantedAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

async function requireSpentReaction(context) {
    if (await checkGrantedAction(context)) return true;
    if (!MidiQOL.hasUsedReaction(context.workflow.actor)) return warn("Use your normal reaction first.");
}

let restored = new WeakSet();
async function restoreReaction(context) {
    let {workflow} = context;
    if (workflow.aborted || restored.has(workflow) || !MidiQOL.hasUsedReaction(workflow.actor) || await checkGrantedAction(context)) return;
    restored.add(workflow);
    await MidiQOL.removeReactionUsed(workflow.actor, true);
    await endGrantedAction(context);
}

registerItemMacros({
    identifier: "mmmUncommonElixirOfJipampa",
    name: "Elixir of Jipampa",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmJipampaSecondReaction",
    name: "Elixir of Jipampa",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireSpentReaction},
        {pass: "rollFinished", priority: 50, macro: restoreReaction}
    ]}
});
