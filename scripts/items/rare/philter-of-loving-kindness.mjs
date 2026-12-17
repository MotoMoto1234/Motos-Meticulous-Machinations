import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function protect({workflow, trigger}) {
    let token = trigger.token;
    if (workflow.item.type !== "spell" || workflow.item.system.school !== "enc" || !workflow.targets.has(token)) return;
    await chrisPremades.utils.workflowUtils.updateTargets(workflow, [...workflow.targets].filter(target => target !== token));
    workflow.hitTargets?.delete(token);
}

registerItemMacros({
    identifier: "mmmRareLovingKindnessEffect", name: "Philter of Loving Kindness",
    midi: {actor: [{pass: "targetPreambleComplete", priority: 10, macro: protect}]}
});
