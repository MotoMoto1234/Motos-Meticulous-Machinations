import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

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
