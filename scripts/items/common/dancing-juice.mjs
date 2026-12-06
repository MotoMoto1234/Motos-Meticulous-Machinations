import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect, pick, warn} from "../shared/consumable-activity.mjs";

async function prepareCoat(w, p) {
    let {actor} = p;

    let choices = actor.items.filter(
        (i) => i.type === "weapon" && ["simpleM", "martialM"].includes(i.system.type.value)
    );
    if (!choices.length) return warn("No eligible equipment is on the user's sheet.");
    p.flags.weapon = await pick(
        w,
        "Choose the item to treat.",
        choices.map((i) => [i.name, i.id])
    );
    if (!actor.items.has(p.flags.weapon)) return true;
}

export {prepareCoat};

export async function offerCoating(marker, w, mark, state, buttons, promptSession) {
    let coating = marker(w.actor, "coat");
    if (coating && mark(coating).weapon === w.item.id) {
        let feature = w.actor.items.find((i) => state(i).commonGrant?.parent === coating.uuid);
        let offered = feature?.system.activities.contents[0],
            victims = [...w.hitTargets];
        if (offered) {
            let answer = await buttons(promptSession(w.actor), coating.name, "Trigger the coating on this hit?", [
                ...victims.map((t) => [t.name, t.id]),
                ["Keep the coating", "keep"]
            ]);
            let victim = victims.find((t) => t.id === answer);
            if (victim && w.actor.effects.has(coating.id))
                await chrisPremades.utils.workflowUtils.syntheticActivityRoll(offered, [victim]);
        }
    }
}

export async function stopMovement(w, t) {
    await effect(
        t.actor,
        w.item,
        "Convulsing · speed 0",
        6,
        ["walk", "fly", "swim", "climb", "burrow"].map((k) => change("system.attributes.movement." + k, 0)),
        {},
        ["turnEnd"]
    );
}

export let coatActivities = {preItemRoll: prepareCoat};

registerItemMacros({
    identifier: "mmmCommonDancingJuice",
    name: "Dancing Juice",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
