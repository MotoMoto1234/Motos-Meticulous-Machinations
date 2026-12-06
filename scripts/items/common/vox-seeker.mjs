import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, mod, remove, state, update, warn, withinReach} from "../shared/consumable-activity.mjs";

export function prepareVox(r, config, mod, a, state) {
    if (r.actorName === "Vox Seeker") {
        config.tokenUpdates["flags." + mod + ".clockworkItem"] = a.item.uuid;
        config.tokenUpdates["flags." + mod + ".summonExpires"] = state(a.item).woundUntil;
    }
}

export async function windSeeker(w, r, item, deployed) {
    if (!deployed && r.retainSummon && item.system.uses.spent >= 1)
        return warn("The spent device has no Vox Seeker to wind.");
    if (deployed && !withinReach(w, deployed)) return warn("Move within reach of the Vox Seeker to wind it.");
    let until = Math.max(game.time.worldTime, state(item).woundUntil ?? 0);
    await item.setFlag(mod, "woundUntil", Math.min(game.time.worldTime + 600, until + 60));
    if (deployed) await update(deployed, {["flags." + mod + ".summonExpires"]: state(item).woundUntil});
    if (deployed && state(deployed).unwoundEffect) {
        let inactive = deployed.actor.effects.get(state(deployed).unwoundEffect);
        if (inactive) await remove(inactive);
        await update(deployed, {["flags." + mod + ".-=unwoundEffect"]: null});
    }
    await chat(w, "Wound for " + Math.ceil((state(item).woundUntil - game.time.worldTime) / 60) + " minutes.");
    return true;
}

registerItemMacros({
    identifier: "mmmCommonVoxSeeker",
    name: "Vox Seeker",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
