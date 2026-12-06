import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mark, remove, utils, warn} from "../shared/consumable-activity.mjs";

async function prepareBubbles(w, p) {
    let {r} = p;

    let drinker = w.activity.id === r.feedId ? w.targets.first() : w.token;
    if (!drinker) return warn("Use Tiny Bubbles from a token on the scene.");
    let point = await utils().crosshairUtils.aimCrosshair({
        token: drinker,
        maxRange: 30,
        crosshairsConfig: {label: "Tiny Bubbles · cube corner", size: 1}
    });
    if (!point || point.cancelled || !point.valid) return true;
    w.commonBubblePoint = {x: point.x, y: point.y};
}

export {prepareBubbles};

export function registerBubbleEntry(primaryGM, state, bursting, mark, update, mod, remove) {
    Hooks.on("moveToken", async (doc, movement) => {
        if (!primaryGM() || !doc.actor || !doc.object || doc.parent !== canvas.scene) return;
        let grid = doc.parent.grid,
            side = (20 * grid.size) / grid.distance;
        for (let template of doc.parent.templates) {
            if (template.t !== "rect" || !state(template).commonZone || bursting.has(template.uuid)) continue;
            let parent = await fromUuid(state(template).commonZone);
            if (!parent || mark(parent).kind !== "bubbles" || parent.disabled) continue;
            let inside = (p) =>
                p.x >= template.x && p.x < template.x + side && p.y >= template.y && p.y < template.y + side;
            let points = [movement.origin, ...(movement.passed?.waypoints ?? []), movement.destination]
                .filter(Boolean)
                .map((p) => doc.getCenterPoint({...doc._source, ...p}));
            let entered = false;
            for (let i = 1; i < points.length && !entered; i++) {
                let a = points[i - 1],
                    b = points[i];
                if (inside(a)) continue;
                let intervals = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (grid.size / 2)));
                for (let n = 1; n <= intervals; n++)
                    if (inside({x: a.x + ((b.x - a.x) * n) / intervals, y: a.y + ((b.y - a.y) * n) / intervals})) {
                        entered = true;
                        break;
                    }
            }
            if (!entered) continue;
            let turn = game.combat?.started
                ? [game.combat.id, game.combat.round, game.combat.turn].join(".")
                : movement.id;
            if (mark(parent).entries?.[doc.id] === turn || bursting.has(template.uuid)) continue;
            bursting.add(template.uuid);
            try {
                let [save] = (await doc.actor.rollSavingThrow({ability: "dex", target: 13})) ?? [];
                if (!save || !parent.parent.effects.has(parent.id)) continue;
                await update(parent, {["flags." + mod + ".commonEffect.entries." + doc.id]: turn});
                if (save.total >= 13) continue;
                let targets = new Set(
                    canvas.tokens.placeables.filter((t) => t.actor && (inside(t.center) || t.id === doc.id))
                );
                let roll = await new CONFIG.Dice.DamageRoll("1d6", {}, {type: "thunder"}).evaluate();
                await roll.toMessage({flavor: "Tiny Bubbles · heard up to one mile away"});
                await MidiQOL.applyTokenDamage(
                    [{type: "thunder", value: roll.total}],
                    roll.total,
                    targets,
                    null,
                    new Set()
                );
                await remove(parent);
            } finally {
                bursting.delete(template.uuid);
            }
        }
    });
}

export async function burstBubbles(w, parent) {
    let template = await fromUuid(mark(parent).template ?? "");
    if (template) {
        let tokens = canvas.tokens.placeables.filter(
            (t) => template.object?.shape?.contains(t.center.x - template.x, t.center.y - template.y) && t.actor
        );
        let roll = await new CONFIG.Dice.DamageRoll("1d6", {}, {type: "thunder"}).evaluate();
        await roll.toMessage({flavor: "Tiny Bubbles"});
        await MidiQOL.applyTokenDamage(
            [{value: roll.total, type: "thunder"}],
            roll.total,
            new Set(tokens),
            w.item,
            new Set(),
            {workflow: w}
        );
    }
    await remove(parent);
    return;
}

export let bubblesActivities = {preItemRoll: prepareBubbles};

registerItemMacros({
    identifier: "mmmCommonTinyBubbles",
    name: "Tiny Bubbles",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
