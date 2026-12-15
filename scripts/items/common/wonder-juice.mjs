import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";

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
