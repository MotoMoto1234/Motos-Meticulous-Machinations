import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=e2c636f045d744196ea5";
import {owned} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";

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
