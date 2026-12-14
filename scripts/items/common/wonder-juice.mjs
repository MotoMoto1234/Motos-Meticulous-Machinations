import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";

async function magicWeapon({workflow}) {
    if (workflow.aborted || workflow.item.type !== "weapon" || !workflow.damageRolls?.length) return;
    for (let roll of workflow.damageRolls) roll.options.properties = [...new Set([...(roll.options.properties ?? []), "mgc"])];
    await workflow.setDamageRolls(workflow.damageRolls);
}

registerItemMacros({
    identifier: "mmmCommonWonderJuice",
    name: "Wonder Juice",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({identifier: "mmmWonderJuiceWeapon", name: "Wonder Juice · Magical weapons",
    midi: {actor: [{pass: "damageRollComplete", priority: 50, macro: magicWeapon}]}});
