import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=4f20b322f76d35425579";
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
