import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {embedded, mod, remove, roll, unarmed, update, utils} from "../../uncommon-consumables.mjs";

export async function useCrunchGrant(w, parent) {
    let actor = w.actor;

    await actor.applyDamage([{type: "piercing", value: await roll("1d6", w.item.name, actor)}]);
    await update(parent, {
        "duration.startTime": game.time.worldTime,
        "duration.seconds": 60,
        ["flags." + mod + ".crunched"]: true
    });
    await remove(w.item);
}

export async function applyCrunchedDamage(w, e, base, f) {
    if (
        !f.crunched ||
        (w.item.type !== "weapon" && !unarmed(w)) ||
        !["piercing", "slashing"].includes(base.options.type)
    )
        return;
    await utils().workflowUtils.bonusDamage(w, "2", {damageType: base.options.type});
}

export function pepperminceTriggers(macros, select = embedded) {
    macros.push(select("midi-actor", "damageRollComplete", "strikeDamage", "workflow, trigger.entity"));
}

registerItemMacros({
    identifier: "mmmUncommonPepperminceSugarbomb",
    name: "Peppermince Sugarbomb",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmEffectStrikeDamage",
    name: "Peppermince Sugarbomb",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: ({workflow, trigger}) => game.modules.get("motos-meticulous-machinations").api.uncommon.strikeDamage(workflow, trigger.entity)}
        ]
    }
});
