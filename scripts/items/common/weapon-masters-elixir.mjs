import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

import {change} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {pick} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";

async function prepareWeaponProf(w, p) {
    let pack = game.packs.get("dnd5e.equipment24");
    let list = (await pack.getIndex({fields: ["system.type", "system.identifier"]})).filter(
        (i) => i.type === "weapon" && ["simpleM", "martialM"].includes(i.system.type.value)
    );
    let key = await pick(
        w,
        "Choose one melee weapon proficiency.",
        list.map((i) => [i.name, i.system.type.baseItem || i.system.identifier])
    );
    if (!key) return true;
    p.changes.push(change("system.traits.weaponProf.value", key, 2));
}

export {prepareWeaponProf};

async function prepareUse(context) {
    return stageItemUse(context, prepareWeaponProf);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyPreparedEffect(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonWeaponMastersElixir",
    name: "Weapon Master's Elixir",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
