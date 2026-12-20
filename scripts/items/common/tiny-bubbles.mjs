import {aimInScene, sceneFeet} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {canSeePoint} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {applyPreparedEffect, mark, remove, state, update} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {placeZone, removeZone} from "./shared/potion-zones.mjs?mmm=c2c558221e75cd487e16";
import {attachGrantedItem, checkGrantedAction, moduleId as mod} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";


async function prepareBubbles(w) {
    let drinker = w.activity.target.affects.type === "self" ? w.token : w.targets.first();
    if (!drinker) return warn("Use Tiny Bubbles from a token on the scene.");
    let point = await aimInScene({
        token: drinker,
        maxRange: sceneFeet(drinker.document.parent, 30),
        crosshairsConfig: {label: "Tiny Bubbles · cube corner", size: 1}
    });
    if (!point || point.cancelled || !point.valid) return true;
    if (!canSeePoint(drinker, point)) return warn("Choose a cube the drinker can see.");
    w.commonBubblePoint = {x: point.x, y: point.y};
}

let zones = new Set();
let bursting = new Set();
let lastEntry = new WeakMap();

function watchZone(template) {
    if (template.parent === globalThis.canvas?.scene && template.t === "rect" && state(template).commonZone) zones.add(template);
}

Hooks.on("canvasReady", () => {
    zones.clear();
    for (let template of canvas.scene.templates) watchZone(template);
});
Hooks.on("canvasTearDown", () => zones.clear());
Hooks.on("createMeasuredTemplate", watchZone);
Hooks.on("deleteMeasuredTemplate", template => zones.delete(template));

Hooks.on("moveToken", async (doc, movement) => {
    if (!zones.size || game.user.id !== game.users.activeGM?.id || doc.parent !== canvas.scene || !doc.object) return;
    let grid = doc.parent.grid;
    let side = (sceneFeet(doc.parent, 20) * grid.size) / grid.distance;
    let points = [movement.origin, ...(movement.passed?.waypoints ?? []), movement.destination]
        .filter(Boolean)
        .map(p => doc.getCenterPoint({...doc._source, ...p}));
    for (let template of zones) {
        if (template.parent !== doc.parent || bursting.has(template.uuid)) continue;
        let inside = (p) =>
            p.x >= template.x && p.x < template.x + side && p.y >= template.y && p.y < template.y + side;
        let entered = false;
        for (let i = 1; i < points.length && !entered; i++) {
            let a = points[i - 1],
                b = points[i];
            if (inside(a) || Math.max(a.x, b.x) < template.x || Math.min(a.x, b.x) >= template.x + side ||
                Math.max(a.y, b.y) < template.y || Math.min(a.y, b.y) >= template.y + side) continue;
            let intervals = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (grid.size / 2)));
            for (let n = 1; n <= intervals; n++)
                if (inside({x: a.x + ((b.x - a.x) * n) / intervals, y: a.y + ((b.y - a.y) * n) / intervals})) {
                    entered = true;
                    break;
                }
        }
        if (!entered || !doc.actor) continue;
        let parent = await fromUuid(state(template).commonZone);
        if (!zones.has(template) || !parent?.active || mark(parent).kind !== "bubbles") continue;
        let turn = game.combat?.started && [game.combat.id, game.combat.round, game.combat.turn].join(".");
        if (bursting.has(template.uuid)) continue;
        if (turn ? mark(parent).entries?.[doc.id] === turn : movement.id && lastEntry.get(template) === movement.id) continue;
        bursting.add(template.uuid);
        try {
            let [save] = (await doc.actor.rollSavingThrow({ability: "dex", target: 13})) ?? [];
            if (!save || !parent.parent.effects.has(parent.id)) continue;
            if (save.total >= 13) {
                if (turn) await update(parent, {["flags." + mod + ".commonEffect.entries." + doc.id]: turn});
                else lastEntry.set(template, movement.id);
                continue;
            }
            let targets = new Set(
                canvas.tokens.placeables.filter((t) => (inside(t.center) || t.id === doc.id) && t.actor)
            );
            await dealThunder(targets);
            await remove(parent);
        } finally {
            bursting.delete(template.uuid);
        }
    }
});

async function dealThunder(targets, workflow) {
    let roll = await new CONFIG.Dice.DamageRoll("1d6", {}, {type: "thunder"}).evaluate();
    await roll.toMessage({flavor: workflow ? "Tiny Bubbles" : "Tiny Bubbles · heard up to one mile away"});
    await MidiQOL.applyTokenDamage(
        [{value: roll.total, type: "thunder"}], roll.total, targets, workflow?.item ?? null,
        new Set(), workflow ? {workflow} : {}
    );
}

async function burstBubbles(w, parent) {
    let template = await fromUuid(mark(parent).template ?? "");
    if (template) {
        let tokens = canvas.tokens.placeables.filter(
            (t) => template.object?.shape?.contains(t.center.x - template.x, t.center.y - template.y) && t.actor
        );
        await dealThunder(new Set(tokens), w);
    }
    await remove(parent);
}

async function prepareUse(context) {
    return stageItemUse(context, prepareBubbles);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    let parent = await applyPreparedEffect(workflow, use, [
        {type: "effect", macros: ["mmmCommonTinyBubbles"]}
    ]);
    if (!parent) return;
    await placeZone(workflow, parent, "bubbles");
    await attachGrantedItem(use.actor, foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].grantedAction), parent);
}

registerItemMacros({
    identifier: "mmmCommonTinyBubbles",
    effect: [{pass: "deleted", priority: 50, macro: removeZone}],
    name: "Tiny Bubbles",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

async function entrySave({workflow}) {
    let parent = await fromUuid(workflow.item.flags["motos-meticulous-machinations"].grantEffect);
    if (workflow.aborted || !parent?.active) return;
    for (let entry of workflow.saveDisplayData ?? []) {
        let target = entry.target;
        if (!target?.actor || !Number.isFinite(Number.parseFloat(entry.rollTotal))) continue;
        if (workflow.failedSaves.has(target)) return burstBubbles(workflow, parent);
    }
}

registerItemMacros({
    identifier: "mmmTinyBubblesAction",
    name: "Tiny Bubbles",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "rollFinished", priority: 50, macro: entrySave}
    ]}
});
