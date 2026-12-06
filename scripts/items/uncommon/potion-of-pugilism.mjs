import {prepareConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {unarmed, utils} from "../../uncommon-consumables.mjs";

export async function applyPugilism(w) {
    if (!unarmed(w)) return;
    await utils().workflowUtils.bonusDamage(w, "1d6", {damageType: "force"});
}

async function onStrikedamage({workflow, trigger}) {
    await game.modules.get("motos-meticulous-machinations").api.uncommon.strikeDamage(workflow, trigger.entity);
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfPugilism",
    name: "Potion of Pugilism",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonPotionOfPugilismPotionOfPugilismEffect",
    name: "Potion of Pugilism",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onStrikedamage}
        ]
    }
});
