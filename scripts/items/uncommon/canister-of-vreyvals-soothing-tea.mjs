import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, mod, roll, update} from "../../uncommon-consumables.mjs";

async function resolveTea(name, item, target) {
    let hot = name.includes("Hot");
    let hp = await roll("1d6+2", item.name, target);
    if (!hot) hp = Math.floor(hp / 2);
    await target.applyDamage(-hp);
    if (target.system.attributes.hp.temp < hp) await update(target, {"system.attributes.hp.temp": hp});
    if (hot)
        for (let source of target.effects.filter(
            (e) => !e.disabled && !e.isSuppressed && ["charmed", "frightened"].some((s) => e.statuses.has(s))
        )) {
            let controller = await effect(target, item, "Soothing Tea · " + source.name, 3600, {
                flags: {suppressed: source.uuid}
            });
            if (controller)
                await update(source, {disabled: true, ["flags." + mod + ".suspension"]: controller.uuid});
        }
}

export {resolveTea};

registerItemMacros({
    identifier: "mmmUncommonCanisterOfVreyvalsSoothingTea",
    name: "Canister of Vreyval's Soothing Tea",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
