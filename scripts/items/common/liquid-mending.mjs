import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=c2c558221e75cd487e16";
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
