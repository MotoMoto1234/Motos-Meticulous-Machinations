import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export function prepareRaven(r, config, mod, a) {
    if (r.raven) {
        config.tokenUpdates.sight = {...config.tokenUpdates.sight, enabled: true};
        config.tokenUpdates["flags." + mod + ".ravenOwner"] = a.actor.uuid;
    }
}

export async function checkRavenDistance(doc, flags, remove) {
    for (let raven of doc.parent.tokens.filter(
        (t) => flags(t).ravenOwner && (t === doc || flags(t).ravenOwner === doc.actor?.uuid)
    )) {
        let owner = doc.parent.tokens.find((t) => t.actor?.uuid === flags(raven).ravenOwner);
        if (
            owner?.object &&
            raven.object &&
            canvas.grid.measurePath([owner.object.center, raven.object.center]).distance > 5280
        )
            await remove(raven);
    }
}

registerItemMacros({
    identifier: "mmmUncommonFeatherTokenRaven",
    name: "Feather Token (Raven)",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
