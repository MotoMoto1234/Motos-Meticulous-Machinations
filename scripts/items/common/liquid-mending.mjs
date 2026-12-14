import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=24370fded662eafe645f";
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
