import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onStrikedamage({workflow, trigger}) {
    await game.modules.get("motos-meticulous-machinations").api.uncommon.strikeDamage(workflow, trigger.entity);
}

registerItemMacros({
    identifier: "mmmUncommonLastRitesRum",
    name: "Last Rites Rum",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonLastRitesRumLastRitesRumEffect",
    name: "Last Rites Rum",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onStrikedamage}
        ]
    }
});
