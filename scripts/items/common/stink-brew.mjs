import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, mark, mod, update, utils} from "../shared/consumable-activity.mjs";

async function initialStink(w, parent, p) {
    let drinker = w.activity.id === p.r.feedId ? w.targets.first() : w.token;
    if (!drinker) return;
    let tokens = utils()
        .tokenUtils.findNearby(drinker, 15, "all", {includeIncapacitated: true})
        .filter((t) => t.actor && t.actor.uuid !== parent.parent.uuid);
    for (let t of tokens) await stinkSave(t.actor, parent, w.item);
}

export async function stinkSave(actor, parent, item) {
    let seen = mark(parent).seen ?? [];
    if (seen.includes(actor.uuid) || actor === parent.parent) return;
    let [roll] = (await actor.rollSavingThrow({ability: "con", target: 13})) ?? [];
    if (!roll) return;
    await update(parent, {
        ["flags." + mod + ".commonEffect.seen"]: [...new Set([...(mark(parent).seen ?? []), actor.uuid])]
    });
    if (roll.total < 13)
        await effect(actor, item, "Cannot approach " + parent.parent.name, parent.duration.remaining ?? 6, [], {
            repelledBy: parent.parent.uuid
        });
}

export {initialStink};

export async function checkStench(marker, doc, stinkSave) {
    for (let t of canvas.tokens.placeables) {
        let s = marker(t.actor, "stink");
        if (!s) continue;
        let within = chrisPremades.utils.tokenUtils.findNearby(t, 15, "all", {includeIncapacitated: true});
        for (let victim of within.filter((v) => v.actor && (doc.actor === t.actor || doc.actor === v.actor)))
            await stinkSave(victim.actor, s, s);
    }
}

export function registerStinkBrewMovement(mark) {
    Hooks.on("preMoveToken", (doc, move) => {
        if (game.user.isGM || !doc.object) return;
        for (let e of doc.actor?.effects ?? []) {
            if (e.disabled || !mark(e).repelledBy) continue;
            let source = canvas.tokens.placeables.find((t) => t.actor?.uuid === mark(e).repelledBy);
            if (!source) continue;
            let dest = doc.getCenterPoint(move.destination),
                distance = (p) => Math.hypot(p.x - source.center.x, p.y - source.center.y);
            if (distance(dest) < distance(doc.object.center)) {
                ui.notifications.warn(
                    "Stink Brew prevents willing approach. The GM can move a creature forcibly."
                );
                return false;
            }
        }
    });
}

export async function repelTarget(w, t, p) {
    await effect(
        t.actor,
        w.item,
        "Cannot approach " + w.actor.name,
        p.parent?.duration.remaining ?? p.seconds ?? 6,
        [],
        {repelledBy: w.actor.uuid}
    );
}

registerItemMacros({
    identifier: "mmmCommonStinkBrew",
    name: "Stink Brew",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
