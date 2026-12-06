import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, pick} from "../shared/consumable-activity.mjs";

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

export let weaponProfActivities = {preItemRoll: prepareWeaponProf};

registerItemMacros({
    identifier: "mmmCommonWeaponMastersElixir",
    name: "Weapon Master's Elixir",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
