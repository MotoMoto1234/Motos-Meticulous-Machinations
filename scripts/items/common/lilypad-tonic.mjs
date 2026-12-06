import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, warn} from "../shared/consumable-activity.mjs";

async function prepareFrog(w, p) {
    let {actor} = p;

    p.frog = await fromUuid("Compendium.dnd5e.actors24.Actor.mmFrog0000000000");
    if (
        !p.frog ||
        !game.user.can("ACTOR_CREATE") ||
        (!game.user.isGM && !game.settings.get("dnd5e", "allowPolymorphing")) ||
        !actor.isOwner ||
        !actor.getActiveTokens().length
    )
        return warn("Use this tonic on a placed token with a GM or an owner who can transform and create actors.");
}

async function applyFrog(w, p) {
    let {actor} = p;
    let item = w.item;
    let settings = new dnd5e.dataModels.settings.TransformationSetting({
        keep: [],
        merge: [],
        effects: [],
        other: [],
        transformTokens: true
    });
    let result = await actor.transformInto(p.frog, settings, {renderSheet: false});
    let form = (Array.isArray(result) ? result[0] : result)?.actor;
    if (form?.isPolymorphed) await effect(form, item, "Lilypad Tonic · Frog", 3600, [], {kind: "frog"});
    return true;
}

export {applyFrog, prepareFrog};

export async function revertFrog(m, e) {
    if (m.kind === "frog" && e.parent.isPolymorphed) await e.parent.revertOriginalForm({renderSheet: false});
}

export async function endFrogAtZero(marker, actor, remove) {
    let e = marker(actor, "frog");
    if (e) await remove(e);
}

export let frogActivities = {preItemRoll: prepareFrog, rollFinished: applyFrog};

registerItemMacros({
    identifier: "mmmCommonLilypadTonic",
    name: "Lilypad Tonic",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
