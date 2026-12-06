import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export async function moveFog(marker, doc, mark, update, pos) {
    let fog = marker(doc.actor, "fog");
    if (fog && mark(fog).template && !mark(fog).stationary) {
        let t = await fromUuid(mark(fog).template);
        if (t) await update(t, pos(doc.object));
    }
}

registerItemMacros({
    identifier: "mmmCommonPotionOfFog",
    name: "Potion of Fog",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
