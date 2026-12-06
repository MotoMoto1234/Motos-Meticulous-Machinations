import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {pick, warn} from "../shared/consumable-activity.mjs";

async function prepareKinetic(w, p) {
    let {actor} = p;

    let choices = actor.items.filter((i) => i.type === "weapon" && !i.system.properties.has("mgc"));
    if (!choices.length) return warn("No eligible equipment is on the user's sheet.");
    p.flags.weapon = await pick(
        w,
        "Choose the item to treat.",
        choices.map((i) => [i.name, i.id])
    );
    if (!actor.items.has(p.flags.weapon)) return true;
}

export {prepareKinetic};

export async function applyKineticPop(marker, w, mark, remove) {
    let e = marker(w.actor, "kinetic");
    if (e && mark(e).weapon === w.item.id && w.hitTargets.size) {
        let base = w.damageRolls[0],
            parts = base.dice.map((d) => d.number + "d" + d.faces);
        if (parts.length) {
            let roll = await new CONFIG.Dice.DamageRoll(parts.join(" + "), {}, base.options).evaluate();
            await w.setDamageRolls([...w.damageRolls, roll]);
            await remove(e);
        }
    }
}

export let kineticActivities = {preItemRoll: prepareKinetic};

registerItemMacros({
    identifier: "mmmCommonKineticPop",
    name: "Kinetic Pop",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
