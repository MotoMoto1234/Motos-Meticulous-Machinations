import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {utils} from "../shared/consumable-activity.mjs";

async function applyDagger(w, p) {
    let {actor} = p;
    let doc = await fromUuid("Compendium.dnd5e.equipment24.Item.phbwepDagger0000");
    if (doc) {
        let data = doc.toObject();
        delete data._id;
        await utils().itemUtils.createItems(actor, [data]);
    }
}

export {applyDagger};

export let daggerActivities = {rollFinished: applyDagger};

registerItemMacros({
    identifier: "mmmCommonCoinsEdge",
    name: "Coin's Edge",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
