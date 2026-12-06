import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {state, warn} from "../shared/consumable-activity.mjs";

export function setOriginalRecipient(item, r, state, mod) {
    if (item.actor && r?.orcStone) {
        let recipient = state(item).stoneRecipient;
        if (!recipient) item.updateSource({["flags." + mod + ".stoneRecipient"]: item.actor.uuid});
        else if (recipient !== item.actor.uuid) item.updateSource({"system.attuned": false});
    }
}

export function checkOriginalRecipient(item, r, changes, state, mod) {
    if (item.actor && r?.orcStone && changes.system?.attuned) {
        if (
            state(item).stoneDust ||
            (state(item).stoneRecipient && state(item).stoneRecipient !== item.actor.uuid)
        ) {
            ui.notifications.warn("Only the original recipient can attune to the Orc Stone.");
            return false;
        }
        foundry.utils.setProperty(changes, "flags." + mod + ".stoneRecipient", item.actor.uuid);
    }
}

export function prepareSpiritToken(r, a, config, mod) {
    if (r.orcStone) {
        let holder = a.getUsageToken(),
            placement = config.placement;
        if (!holder || holder.parent !== canvas.scene) return false;
        let {width, height, shape} = placement.prototypeToken;
        let end = holder.getCenterPoint({...placement, width, height, shape});
        let distance = canvas.grid.measurePath([holder.getCenterPoint(), end]).distance;
        let units = String(holder.parent.grid.units || "ft")
            .toLowerCase()
            .replace(/\.$/, "");
        units = {feet: "ft", foot: "ft", meters: "m", metres: "m"}[units] ?? units;
        if (!(dnd5e.utils.convertLength(distance, units, "ft") <= r.range)) {
            ui.notifications.warn("Place the orc spirit within 30 feet. Use the same summon card to try again.");
            return false;
        }
        let spoken = a.actor.system.traits.languages.labels.languages;
        let custom = config.actor.system.traits.languages.custom;
        if (spoken.length)
            config.actorUpdates["system.traits.languages.custom"] = [custom, "Understands " + spoken.join(", ")]
                .filter(Boolean)
                .join("; ");
        config.tokenUpdates["flags." + mod + ".orcSpirit"] = true;
        config.tokenUpdates["flags." + mod + ".dismissOnDeath"] = true;
    }
}

export function registerOrcStoneTokenDeletion(primaryGM, state, clearSpentStone) {
    Hooks.on("deleteToken", (token) => {
        if (primaryGM() && state(token).orcSpirit) return clearSpentStone(state(token).summonItem);
    });
}

export function registerOrcStoneSceneDeletion(primaryGM, state, clearSpentStone) {
    Hooks.on("deleteScene", async (scene) => {
        if (!primaryGM()) return;
        let sources = new Set(scene.tokens.filter((t) => state(t).orcSpirit).map((t) => state(t).summonItem));
        for (let uuid of sources) await clearSpentStone(uuid);
    });
}

export async function checkOrcRecipient(w, item) {
    if (state(item).stoneDust || !item.system.attuned || state(item).stoneRecipient !== w.actor.uuid)
        return warn("Only the stone’s attuned recipient can summon its spirit.");
    if (!w.activity.getUsageToken()) return warn("Place the recipient’s token before summoning an orc spirit.");
}

registerItemMacros({
    identifier: "mmmUncommonOrcStone",
    name: "Orc Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
