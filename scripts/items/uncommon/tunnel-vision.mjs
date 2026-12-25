import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {strikeDamage} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {update} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

async function applyTunnelVision(w, e, base, f) {
    if (w.item.type !== "weapon" || (game.combat?.started && game.combat.combatant?.actor !== w.actor)) return;
    let turn = game.combat?.started ? [game.combat.id, game.combat.round, game.combat.turn].join(".") : w.id;
    if (f.turn !== turn) {
        await update(e, {["flags." + mod + ".turn"]: turn});
        await chrisPremades.utils.workflowUtils.bonusDamage(w, "1d12", {damageType: base.options.type});
    }
}

async function onStrikedamage({workflow, trigger}) {
    await strikeDamage(workflow, trigger.entity, applyTunnelVision);
}

registerItemMacros({
    identifier: "mmmUncommonTunnelVision",
    name: "Tunnel Vision",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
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
