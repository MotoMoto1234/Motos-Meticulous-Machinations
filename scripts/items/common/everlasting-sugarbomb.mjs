import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {owned, pick, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function checkBite({workflow}) {
    if (workflow.aborted) return true;
    if (workflow.activity.name !== "Bite through Center") return;
    let item = owned(workflow);
    if (!item || item.system.uses.spent >= Number(item.system.uses.max)) return warn("The sugarbomb has dissolved.");
    let ability = await pick(workflow, "Which ability will you use to bite through?", [["Strength", "str"], ["Constitution", "con"]]);
    if (!ability) return true;
    let [roll] = await workflow.actor.rollAbilityCheck({ability, target: 25}) ?? [];
    if (!roll || roll.total < 25 || !owned(workflow)) return true;
}

registerItemMacros({
    identifier: "mmmCommonEverlastingSugarbomb",
    name: "Everlasting Sugarbomb",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkBite}
    ]}
});
