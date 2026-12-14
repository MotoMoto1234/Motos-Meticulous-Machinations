import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {applyPreparedEffect, effect, mark, update} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {dice} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {attachGrantedItem, checkGrantedAction, moduleId as mod} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let utils = () => chrisPremades.utils;

async function checkNearby(drinker, parent, item) {
    if (!drinker) return;
    let tokens = utils()
        .tokenUtils.findNearby(drinker, sceneFeet(canvas.scene, 15), "all", {includeIncapacitated: true})
        .filter((t) => t.actor && t.actor.uuid !== parent.parent.uuid);
    for (let t of tokens) await stinkSave(t.actor, parent, item);
}

let pending = new WeakMap();

async function stinkSave(actor, parent, item, failed) {
    let key = actor.uuid.replaceAll(".", "_");
    let rolling = pending.get(parent);
    if (!rolling) pending.set(parent, rolling = new Set());
    if (rolling.has(actor.uuid) || mark(parent).seen?.[key] || actor === parent.parent) return;
    rolling.add(actor.uuid);
    try {
        if (failed === undefined) {
            let [roll] = (await actor.rollSavingThrow({ability: "con", target: 13})) ?? [];
            if (!roll) return;
            failed = roll.total < 13;
        }
        if (!parent.parent.effects.has(parent.id)) return;
        await update(parent, {["flags." + mod + ".commonEffect.seen." + key]: true});
        if (failed) await effect(actor, item, "Cannot approach " + parent.parent.name, parent.duration.remaining ?? 6,
            [], {repelledBy: parent.parent.uuid});
    } finally {
        rolling.delete(actor.uuid);
    }
}

function emitStench({trigger}) {
    return checkNearby(trigger.token, trigger.entity, trigger.entity);
}

async function enterStench({trigger}) {
    let victim = trigger.target;
    if (!victim?.actor || victim.document.hidden) return;
    for (let source of utils().tokenUtils.findNearby(victim, sceneFeet(canvas.scene, 15), "all", {includeIncapacitated: true})) {
        let parent = source.actor?.effects.find(effect => effect.active && mark(effect).kind === "stink");
        if (parent) await stinkSave(victim.actor, parent, parent);
    }
}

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

async function prepareUse(context) {
    return stageItemUse(context);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    use.seconds = await dice(workflow, "1d4") * 6;
    let parent = await applyPreparedEffect(workflow, use, [{type: "movement", macros: ["mmmCommonStinkBrew"]}]);
    if (!parent) return;
    let drinker = workflow.activity.target.affects.type === "self" ? workflow.token : workflow.targets.first();
    await checkNearby(drinker, parent, workflow.item);
    await attachGrantedItem(use.actor, foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].grantedAction), parent);
}

registerItemMacros({
    identifier: "mmmCommonStinkBrew",
    name: "Stink Brew",
    movement: [
        {pass: "moved", priority: 50, macro: emitStench},
        {pass: "movedNear", get distance() { return sceneFeet(canvas.scene, 15); }, priority: 50, macro: enterStench}
    ],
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
        await stinkSave(target.actor, parent, workflow.item, workflow.failedSaves.has(target));
    }
}

registerItemMacros({
    identifier: "mmmStinkBrewAction",
    name: "Stink Brew",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "rollFinished", priority: 50, macro: entrySave}
    ]}
});
