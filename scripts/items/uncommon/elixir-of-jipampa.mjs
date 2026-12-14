import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {grantDrinkerAction, checkGrantedAction, endGrantedAction} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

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
