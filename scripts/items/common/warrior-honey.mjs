import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect} from "../shared/consumable-activity.mjs";

async function applyWarrior(w, p) {
    let {actor} = p;
    let item = w.item;
    await effect(
        actor,
        item,
        "Warrior Honey · Initiative",
        3600,
        [change("system.attributes.init.roll.mode", 1)],
        {},
        ["isInitiative"]
    );
    p.label = "First melee attack";
    p.changes = ["mwak", "msak"].map((t) => change("flags.midi-qol.advantage.attack." + t, 1));
}

export {applyWarrior};

export async function endFirstAttack(marker, w, remove) {
    let warrior = marker(w.actor, "warrior");
    if (warrior && w.attackRoll && ["msak", "mwak"].includes(w.activity.actionType)) await remove(warrior);
}

export let warriorActivities = {rollFinished: applyWarrior};

registerItemMacros({
    identifier: "mmmCommonWarriorHoney",
    name: "Warrior Honey",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
