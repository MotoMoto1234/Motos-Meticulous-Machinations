import {prepareConsumableTrigger, resolveConsumableTrigger} from "../../shared/consumable-activity.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {choose, unarmed} from "../../../uncommon-consumables.mjs";

export async function changeStrikeType(w, e, base, f) {
    if (!unarmed(w)) return;
    let choice = await choose(w.actor, e.name, "Choose the damage for this strike.", [
        ["Normal", "normal"],
        [f.commonEffect.strikeType, "change"]
    ]);
    if (choice !== "change") return;
    base.options.type = f.commonEffect.strikeType;
    await w.setDamageRolls(w.damageRolls);
}

async function onStrikedamage({workflow, trigger}) {
    await game.modules.get("motos-meticulous-machinations").api.uncommon.strikeDamage(workflow, trigger.entity);
}

registerItemMacros({
    identifier: "mmmUncommonSalamanderSauce",
    name: "Salamander Sauce",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonSalamanderSauceSalamanderSauceEffect",
    name: "Salamander Sauce",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onStrikedamage}
        ]
    }
});
