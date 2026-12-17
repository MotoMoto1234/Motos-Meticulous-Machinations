import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=fcf2b8787cae4e4d8ac9";
async function checkMending({workflow}) {
    let spell = await findConfiguredSpell(workflow.item, "Mending");
    if (!spell || spell.uuid !== workflow.activity.spell.uuid) return true;
}

registerItemMacros({
    identifier: "mmmCommonLiquidMending",
    name: "Liquid Mending",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkMending}
    ]}
});
