import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {owned} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
