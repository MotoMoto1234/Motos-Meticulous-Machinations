import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {feetLabel, rangeInFeet, sceneFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=c2c558221e75cd487e16";
import {ask} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {canSeePoint} from "../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let title = "Fenris's Howl";
let casts = new WeakMap();
let pending = new Map();
let rewarded = new WeakSet();

function inside(token, point, radius) {
    let centers = chrisPremades.utils.tokenUtils.getTokenCenterPoints(token.document);
    return (centers.length ? centers : [token.center]).some(center =>
        Math.hypot(center.x - point.x, center.y - point.y) <= radius * canvas.dimensions.distancePixels + 1e-6);
}

function listener(token, point, radius) {
    let actor = token.actor;
    return ["character", "npc"].includes(actor?.type) && MidiQOL.isTargetable(token) && (game.user.isGM || token.isVisible) &&
        !["deafened", "unconscious", "dead", "silenced"].some(status => actor.statuses.has(status)) &&
        inside(token, point, radius);
}

function stop(message) {
    ui.notifications.warn(message);
    return true;
}

async function choose({activity, token, config, dialog}) {
    if (!token) return stop("Place the caster on the active scene first.");
    let workflow = config.workflow;
    let scene = token.document.parent;
    if (!canvas.ready || canvas.scene !== scene) return stop("Place the caster on the active scene first.");
    let range = rangeInFeet(activity.range, 120);
    let radius = sceneFeet(scene, 60);
    let size = 2 * radius / scene.grid.distance;
    let aim = await chrisPremades.utils.crosshairUtils.aimCrosshair({token, crosshairsConfig: {
        size, icon: activity.item.img, label: `${title} · ${feetLabel(range)} range`,
        lockSize: true, fillColor: "#9778df", fillAlpha: 0.15
    }});
    if (!aim || aim.cancelled) return true;
    let point = {x: aim.x, y: aim.y};
    let valid = () => !workflow.aborted && canvas.scene === scene && scene.tokens.has(token.id) &&
        inside(token, point, sceneFeet(scene, range)) && canSeePoint(token, point);
    if (!valid()) return stop(`Choose a point you can see within ${feetLabel(range)}.`);
    let targets = canvas.tokens.placeables.filter(target => listener(target, point, radius));
    if (!targets.length) return stop("No eligible listeners are inside the howl.");
    let session = {userId: game.user.id, actorName: token.name, valid, rollMode: activity.midiProperties.rollMode};
    let selected = await ask(session, {
        title, buttons: "okCancel",
        content: `<section style="background:linear-gradient(115deg,#141834,#422663);border:1px solid #ab95da;border-radius:10px;color:#f6f3ff;padding:12px;display:flex;gap:12px;align-items:center">
            <img src="icons/creatures/abilities/wolf-howl-moon-purple.webp" width="64" height="64" style="border-radius:50%;border:1px solid #c5b3f2" alt="">
            <div><strong style="color:#d4c6ff">The wolf calls</strong>
            <p>Choose creatures within ${feetLabel(60)} who can hear you. Leave out anyone shielded from the sound.</p></div></section>`,
        inputs: [["checkbox", targets.map(target => ({
            name: target.id, label: foundry.utils.escapeHTML(target.name),
            options: {image: target.document.texture.src, isChecked: game.user.targets.has(target)}
        })), {displayAsRows: true}]]
    });
    if (!selected?.buttons || !valid()) return true;
    let chosen = targets.filter(target => selected[target.id] === true && scene.tokens.has(target.id) && listener(target, point, radius));
    if (!chosen.length) return stop("Choose at least one creature who can hear the howl.");
    await chrisPremades.utils.workflowUtils.updateTargets(workflow, chosen);
    workflow.expectedTemplateCount = 0;
    workflow.workflowOptions.ignoreUserTargets = true;
    workflow.workflowOptions.targetConfirmation = "never";
    foundry.utils.setProperty(config, "create.measuredTemplate", false);
    foundry.utils.setProperty(dialog, "display.create.measuredTemplate", false);
    casts.set(workflow, {point, size, chosen, radius, scene});
}

async function target(args) {
    try {
        return await choose(args);
    } catch (error) {
        console.error(title, error);
        return stop("The howl could not select its listeners. The cast was cancelled.");
    }
}

async function pulse(workflow, cast) {
    let {item, chatCard} = workflow;
    if (item.flags.autoanimations?.isEnabled || workflow.token.document.hidden || chatCard?.blind ||
        chatCard?.whisper?.length || !globalThis.Sequence) return;
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!itemUtils.getConfig(item, "playAnimation")) return;
        let file = animationSource(itemUtils.getConfig(item, "howlAnimation"));
        if (!file) return;
        let sequence = new Sequence();
        sequence.effect().file(file).atLocation(cast.point).size(cast.size, {gridUnits: true}).tint("#ac86ff");
        await sequence.play();
    } catch (error) {
        console.warn("Fenris's Howl animation unavailable", error);
    }
}

async function release({workflow}) {
    let cast = casts.get(workflow);
    if (!cast || workflow.aborted) return;
    casts.delete(workflow);
    let chosen = cast.chosen.filter(token => canvas.scene === cast.scene && canvas.scene.tokens.has(token.id) &&
        listener(token, cast.point, cast.radius));
    if (chosen.length !== workflow.targets.size || chosen.some(token => !workflow.targets.has(token))) {
        workflow.setTargets(new Set(chosen));
    }
    if (canvas.scene !== cast.scene) return;
    void pulse(workflow, cast);
}

function fear(effect) {
    return effect.flags[moduleId]?.fenrisFear;
}

function feeding(effect) {
    return effect.flags[moduleId]?.fenrisSources;
}

function sustains(effect) {
    return effect?.active && fear(effect) && effect.statuses.has("frightened") &&
        effect.parent.statuses.has("frightened") && !chrisPremades.utils.actorUtils.checkTrait(effect.parent, "ci", "frightened");
}

function durationSeconds(effect) {
    let duration = effect.duration;
    return duration?.seconds || duration?.rounds * CONFIG.time.roundTime || 60;
}

async function synchronize(item, effect, removed) {
    let actor = item.actor;
    let boon = actor.effects.find(feeding);
    let previous = boon ? feeding(boon) : [];
    let sources = new Set(previous);
    if (removed) sources.delete(effect.uuid);
    else sources.add(effect.uuid);
    let active = [...sources].map(uuid => fromUuidSync(uuid, {strict: false})).filter(sustains);
    let live = active.map(source => source.uuid);
    if (!live.length) {
        if (boon) await boon.delete();
        return;
    }
    let seconds = Math.max(...active.map(durationSeconds));
    if (boon) {
        if (previous.length === live.length && live.every(uuid => previous.includes(uuid))) return;
        let updates = {[`flags.${moduleId}.fenrisSources`]: live};
        if (!removed && live.includes(effect.uuid) && !previous.includes(effect.uuid)) {
            if (boon.duration.rounds) updates["duration.rounds"] = Math.ceil(seconds / CONFIG.time.roundTime);
            else updates["duration.seconds"] = seconds;
            updates["duration.startTime"] = game.time.worldTime;
            updates["duration.startRound"] = game.combat?.round ?? null;
            updates["duration.startTurn"] = game.combat?.turn ?? null;
        }
        await boon.update(updates);
        return;
    }
    await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: title, img: item.img, origin: item.uuid, transfer: false, duration: {seconds},
        changes: [{key: "system.attributes.movement.all", mode: 0, value: "*2", priority: 30}],
        flags: {
            [moduleId]: {fenrisSources: live},
            "chris-premades": {macros: {midi: {actor: ["mmmFenrisHowl"]}}}
        }
    }, {animate: false});
}

function track(effect, removed = false) {
    let item = chrisPremades.utils.effectUtils.getOriginItemSync(effect);
    if (!item?.actor || item.flags["chris-premades"]?.info?.identifier !== "fenrisHowl") return;
    let key = item.actor.uuid;
    let task = (pending.get(key) ?? Promise.resolve()).then(() => synchronize(item, effect, removed))
        .catch(error => console.error(title, error));
    pending.set(key, task);
    return task.finally(() => {if (pending.get(key) === task) pending.delete(key);});
}

function refreshFears(actor) {
    return Promise.all(actor.effects.filter(fear).map(effect => track(effect)));
}

Hooks.on("updateActor", (actor, changes) => {
    if (changes.system?.traits?.ci && game.users.activeGM?.isSelf) return refreshFears(actor);
});

for (let event of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(event, (effect, changes) => {
    if (!game.users.activeGM?.isSelf) return;
    let actor = effect.parent?.documentName === "Actor" ? effect.parent : effect.parent?.actor;
    if (!actor) return;
    let updating = event === "updateActiveEffect";
    if (updating && fear(effect) && ("disabled" in changes || "statuses" in changes)) return track(effect);
    if ((updating && "changes" in changes) || effect.changes.some(change => change.key === "system.traits.ci.value")) {
        return refreshFears(actor);
    }
});

Hooks.on("deleteToken", token => {
    if (token.actorLink || !game.users.activeGM?.isSelf) return;
    for (let effect of token.actor?.effects ?? []) if (fear(effect)) void track(effect, true);
});

let splitDamage = new WeakMap();

async function strike({workflow, trigger: {entity}}) {
    let {workflowUtils} = chrisPremades.utils;
    if (workflow.aborted || rewarded.has(workflow) || !entity.active || !feeding(entity) ||
        !workflow.token || !workflow.attackRoll || !workflowUtils.isAttackType(workflow)) return;
    let hits = new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])]);
    let enemies = [...hits].filter(token => token.document.disposition * workflow.token.document.disposition === -1 &&
        token.actor?.statuses.has("frightened"));
    if (!enemies.length) return;
    rewarded.add(workflow);
    if (enemies.length === hits.size) {
        await workflowUtils.bonusDamage(workflow, "3d6[necrotic]", {damageType: "necrotic"});
    } else {
        splitDamage.set(workflow, enemies);
    }
}

async function finishSplit({workflow}) {
    let enemies = splitDamage.get(workflow);
    if (!enemies || workflow.aborted) return;
    splitDamage.delete(workflow);
    let targets = enemies.filter(token => workflow.hitTargets.has(token) || workflow.hitTargetsEC?.has(token));
    if (!targets.length) return;
    let roll = await new CONFIG.Dice.DamageRoll("3d6[necrotic]", workflow.activity.getRollData(),
        {type: "necrotic", isCritical: workflow.isCritical}).evaluate();
    await roll.toMessage({speaker: workflow.speaker, flavor: title}, {rollMode: workflow.rollOptions?.rollMode});
    await MidiQOL.applyTokenDamageMany(targets.map(token => ({
        token, totalDamage: roll.total, damageDetail: [{value: roll.total, type: "necrotic", properties: new Set(["mgc"])}]
    })), workflow.item, {workflow});
}

registerItemMacros({
    identifier: "mmmFenrisHowl", name: title,
    midi: {
        item: [{pass: "preTargeting", priority: 50, macro: target}, {pass: "preambleComplete", priority: 50, macro: release}],
        actor: [{pass: "damageRollComplete", priority: 50, macro: strike}, {pass: "rollFinished", priority: 50, macro: finishSplit}]
    },
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => track(trigger.entity)},
        {pass: "deleted", priority: 50, macro: ({trigger}) => track(trigger.entity, true)}
    ]
});
