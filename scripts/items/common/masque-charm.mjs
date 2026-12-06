import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {owned} from "../shared/consumable-activity.mjs";

async function prepareMasque(w, p) {
    let item = owned(w);
    if (w.activity.name.includes("Six-Hour")) {
        p.seconds = 21600;
        p.flags.exhaustCharm = item.uuid;
    }
}

export {prepareMasque};

export async function exhaustCharm(m, update) {
    if (m.exhaustCharm) {
        let item = await fromUuid(m.exhaustCharm);
        if (item) await update(item, {"system.uses.recovery": [], "system.uses.max": "1", "system.uses.spent": 1});
    }
}

export let masqueActivities = {preItemRoll: prepareMasque};

registerItemMacros({
    identifier: "mmmCommonMasqueCharm",
    name: "Masque Charm",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
