import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function target({workflow}) {
    let targets = [...workflow.targets];
    if (!targets.length) return;
    let actor = targets[0].actor;
    let type = actor && chrisPremades.utils.actorUtils.typeOrRace(actor);
    if (targets.length === 1 && (type === "construct" || type === "object" || actor?.type === "vehicle")) return;
    ui.notifications.warn("Choose one Construct or object. An unrepresented scene object can be resolved by the GM.");
    return true;
}

registerItemMacros({
    identifier: "mmmRareSizzlingSerum", name: "Sizzling Serum",
    midi: {item: [{pass: "preItemRoll", priority: 10, macro: target}]}
});
