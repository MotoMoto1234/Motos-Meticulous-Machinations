import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let affectedTypes = new Set(["aberration", "fiend", "undead"]);

async function filterBlast({workflow}) {
    let targets = [...workflow.targets].filter(token => token.actor && affectedTypes.has(chrisPremades.utils.actorUtils.typeOrRace(token.actor)));
    await chrisPremades.utils.workflowUtils.updateTargets(workflow, targets);
}

registerItemMacros({
    identifier: "mmmRareGrenadeOfRemorse",
    name: "Grenade of Remorse",
    midi: {item: [{pass: "preambleComplete", priority: 10, macro: filterBlast}]}
});
