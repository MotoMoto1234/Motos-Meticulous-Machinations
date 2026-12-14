import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=2fbf96c57a942fd1079a";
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
