import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=24370fded662eafe645f";
import {owned} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

async function release(context) {
    if (await prepareSingleSummon(context)) return true;
    let {workflow} = context;
    let bound = await bindMonsterProfile(owned(workflow), workflow.activity, "Poisonous Snake",
        "Compendium.dnd5e.monsters.Actor.D5rwVIxmfFrdyyxT");
    if (!bound) return true;
}

registerItemMacros({
    identifier: "mmmCommonCarbonatedSnake",
    name: "Carbonated Snake",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: release}
    ]}
});
