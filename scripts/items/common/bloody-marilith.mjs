import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, state, update} from "../shared/consumable-activity.mjs";

async function applyMarilith(w, p) {
    let {actor} = p;
    let repeated = Boolean(state(actor).marilith);
    p.flags.lethargy = repeated;
    await update(actor, {["flags." + mod + ".marilith"]: true});
}

export {applyMarilith};

export async function applyLethargy(m, effect, e) {
    if (m.kind === "marilith" && m.lethargy)
        await effect(
            e.parent,
            e,
            "Bloody Marilith · Lethargy",
            6,
            ["walk", "fly", "climb", "swim", "burrow"].map((k) => ({
                key: "system.attributes.movement." + k,
                mode: 5,
                value: "0",
                priority: 30
            })),
            {kind: "lethargy"},
            ["turnEnd"]
        );
}

export function registerMarilithReaction(marker) {
    Hooks.on("midi-qol.preItemRoll", (w) => {
        if (marker(w.actor, "lethargy") && ["action", "bonus", "reaction"].includes(w.activity.activation.type))
            return false;
    });
}

export let marilithActivities = {rollFinished: applyMarilith};

registerItemMacros({
    identifier: "mmmCommonBloodyMarilith",
    name: "Bloody Marilith",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
