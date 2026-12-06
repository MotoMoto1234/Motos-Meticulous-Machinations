import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {pick} from "../shared/consumable-activity.mjs";

async function prepareBird(w, p) {
    if (
        (await pick(w, "Can the toy carry you and your gear within its 200 lb limit?", [
            ["Yes, concentrate", "yes"],
            ["Cancel", "no"]
        ])) !== "yes"
    )
        return true;
}

export {prepareBird};

export function registerBirdDamage(marker, remove) {
    Hooks.on("dnd5e.preApplyDamage", (actor, amount) => {
        if (amount <= 0 || !marker(actor, "bird")) return;
        let e = marker(actor, "bird");
        void (async () => {
            let con = actor.effects.find((c) => c.origin === e.origin && c.statuses.has("concentrating"));
            if (con) await remove(con);
            if (actor.effects.has(e.id)) await remove(e);
        })();
    });
}

export let birdActivities = {preItemRoll: prepareBird};

registerItemMacros({
    identifier: "mmmCommonBirdOfAFeather",
    name: "Bird of a Feather",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
