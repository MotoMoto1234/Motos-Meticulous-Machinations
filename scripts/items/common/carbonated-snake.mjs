import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=4f20b322f76d35425579";
import {owned} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";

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
