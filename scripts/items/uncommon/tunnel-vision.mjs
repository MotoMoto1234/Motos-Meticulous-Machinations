import {prepareConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, update, utils} from "../../uncommon-consumables.mjs";

export async function applyTunnelVision(w, e, base, f) {
    if (w.item.type !== "weapon" || (game.combat?.started && game.combat.combatant?.actor !== w.actor)) return;
    let turn = game.combat?.started ? [game.combat.id, game.combat.round, game.combat.turn].join(".") : w.id;
    if (f.turn !== turn) {
        await update(e, {["flags." + mod + ".turn"]: turn});
        await utils().workflowUtils.bonusDamage(w, "1d12", {damageType: base.options.type});
    }
}

async function onStrikedamage({workflow, trigger}) {
    await game.modules.get("motos-meticulous-machinations").api.uncommon.strikeDamage(workflow, trigger.entity);
}

registerItemMacros({
    identifier: "mmmUncommonTunnelVision",
    name: "Tunnel Vision",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonTunnelVisionTunnelVisionEffect",
    name: "Tunnel Vision",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onStrikedamage}
        ]
    }
});
