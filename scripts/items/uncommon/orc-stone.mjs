import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {linkedSummons, openSummon} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {state, remove} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";

Hooks.on("preCreateItem", item => {
    if (state(item).companion?.orcStone && item.actor) {
        let recipient = state(item).stoneRecipient;
        if (!recipient) item.updateSource({["flags." + mod + ".stoneRecipient"]: item.actor.uuid});
        else if (recipient !== item.actor.uuid) item.updateSource({"system.attuned": false});
    }
});

Hooks.on("preUpdateItem", (item, changes) => {
    if (changes.system?.attuned && state(item).companion?.orcStone && item.actor) {
        if (
            state(item).stoneDust ||
            (state(item).stoneRecipient && state(item).stoneRecipient !== item.actor.uuid)
        ) {
            ui.notifications.warn("Only the original recipient can attune to the Orc Stone.");
            return false;
        }
        foundry.utils.setProperty(changes, "flags." + mod + ".stoneRecipient", item.actor.uuid);
    }
});

export function prepareSpiritToken(r, a, config) {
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

export function markSpentStone(patch) {
    if (patch["flags." + mod + ".placements"] !== 3) return;
    Object.assign(patch, {
        name: "Orc Stone · Summoned Spirits",
        ["flags." + mod + ".stoneDust"]: true,
        "system.attuned": false,
        "system.attunement": "",
        "system.equipped": false,
        "system.weight.value": 0,
        "system.price.value": 0
    });
}

let removing = new Set();

export async function clearSpentStone(uuid) {
    let stone = await fromUuid(uuid);
    if (!state(stone).stoneDust || removing.has(uuid) || linkedSummons(stone).length) return;
    removing.add(uuid);
    try {
        await remove(stone);
    } finally {
        removing.delete(uuid);
    }
}

function checkOrcRecipient(w, item) {
    if (state(item).stoneDust || !item.system.attuned || state(item).stoneRecipient !== w.actor.uuid)
        return warn("Only the stone’s attuned recipient can summon its spirit.");
    if (!w.activity.getUsageToken()) return warn("Place the recipient’s token before summoning an orc spirit.");
}

async function prepareSummon({workflow}) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    if (checkOrcRecipient(workflow, item)) return true;
    if (!workflow.activity.canSummon || item.system.uses.spent >= Number(item.system.uses.max)) return warn("The summon needs an available use and permission to place its token.");
}

registerItemMacros({
    identifier: "mmmUncommonOrcStone",
    name: "Orc Stone",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSummon}
    ]}
});

registerMedkitRule("orcStone", ["stoneRecipient", "stoneDust"], (item, changes, state) => {
    if (!state.stoneDust) return;
    changes.name = item.name;
    changes.system.attuned = false;
    changes.system.attunement = "";
    changes.system.equipped = false;
    if (changes.system.weight) changes.system.weight.value = 0;
    if (changes.system.price) changes.system.price.value = 0;
});
