const moduleId = "motos-meticulous-machinations";
const cpr = "chris-premades";
const flag = "weaponMasteryVex";
const icon = "icons/svg/target.svg";
const palette = ["#ffd375", "#70edff", "#ff8b91", "#bda0ff", "#9bef80", "#f49de7", "#80b4ff", "#ffad76"];
const privateTint = "#70edff";
const markers = new Map();
const loading = new Set();
const decorating = new WeakSet();
let wanted = new Set();
let texture;
let mode = "paired";
let registered = false;
let listeners = [];

const cprTarget = effect => effect.flags?.[cpr]?.mastery?.vex?.target;
const vexVisual = effect => effect.flags?.[moduleId]?.[flag];
const reportError = error => console.warn("Machinations Vex visual failed", error);

export function sequencerAvailable() {
    return Boolean(game.modules.get("sequencer")?.active);
}

function sourceTint(uuid) {
    let hash = 0;
    for (const char of uuid) hash = (31 * hash + char.charCodeAt(0)) >>> 0;
    return palette[hash % palette.length];
}

function viewerFor(actor) {
    if (!game.user.isGM && actor.testUserPermission(game.user, "OWNER")) return game.user.id;
    const owner = chrisPremades.utils.socketUtils.firstOwner(actor);
    return owner?.active && !owner.isGM ? owner.id : game.user.id;
}

async function decorateVex(effect, workflow, target) {
    if (vexVisual(effect) || mode === "off") return;
    const source = workflow.token.document;
    const paired = mode === "paired" || !sequencerAvailable();
    const visual = {
        source: source.uuid, target: target.document.uuid,
        mode: paired ? "paired" : "private",
        viewer: paired ? null : viewerFor(workflow.actor)
    };
    const update = {[`flags.${moduleId}.${flag}`]: visual};
    const tint = sourceTint(source.uuid);
    if (paired) {
        Object.assign(update, {
            name: game.i18n.format("MMM.WeaponMastery.VexAgainst", {name: target.name}),
            img: icon, tint
        });
    }
    const {effectUtils, genericUtils} = chrisPremades.utils;
    await genericUtils.update(effect, update);
    if (!paired || !target.actor || !workflow.actor.effects.has(effect.id)) return;
    const marker = await effectUtils.createEffect(target.actor, {
        name: game.i18n.format("MMM.WeaponMastery.VexFrom", {name: workflow.token.name}),
        img: icon, tint, origin: effect.uuid, transfer: false,
        duration: effect.toObject().duration,
        changes: [],
        flags: {
            dnd5e: {dependentOn: effect.uuid},
            dae: {stackable: "multi"}
        }
    }, {animate: false});
    if (marker && !workflow.actor.effects.has(effect.id) && fromUuidSync(marker.uuid)) {
        await genericUtils.remove(marker);
    }
}

function wrapVex() {
    if (registered) return;
    const api = globalThis.chrisPremades?.utils?.macroUtils;
    const original = api?.getMacro("vexMastery", "modern");
    if (typeof original?.masteryMacro !== "function") return;
    api.registerMacros([{
        ...original, identifier: "vexMastery", rules: "modern",
        async masteryMacro(args) {
            const {workflow} = args;
            const target = workflow.targets.first();
            if (mode === "off" || !workflow.token?.document || !target?.actor) return original.masteryMacro(args);
            const before = new Set(workflow.actor.effects.filter(effect => cprTarget(effect) === target.id).map(effect => effect.id));
            const result = await original.masteryMacro(args);
            const effect = workflow.actor.effects.find(effect => effect.active && cprTarget(effect) === target.id &&
                !before.has(effect.id) && !vexVisual(effect) && !decorating.has(effect));
            if (!effect) return result;
            decorating.add(effect);
            try {
                await decorateVex(effect, workflow, target);
            } catch (error) {
                reportError(error);
            } finally {
                decorating.delete(effect);
            }
            return result;
        }
    }]);
    registered = true;
}

function targetFor(visual) {
    if (visual?.mode !== "private" || visual.viewer !== game.user.id || !canvas.ready) return;
    const document = fromUuidSync(visual.target);
    if (document?.parent === canvas.scene && !document.object?.destroyed) return document.object;
}

function removeMarker(target) {
    const sprite = markers.get(target);
    markers.delete(target);
    if (!sprite || sprite.destroyed) return;
    sprite.parent?.removeChild(sprite);
    sprite.destroy();
}

function positionMarker(target, sprite) {
    const size = Math.max(14, Math.min(canvas.grid.size * 0.28, 28));
    sprite.width = size;
    sprite.height = size;
    // Stay above the art, with room for the token's effect icons along its sides.
    sprite.position.set(target.w / 2, -size * 0.6);
}

async function addMarker(target) {
    if (loading.has(target)) return;
    loading.add(target);
    try {
        const image = await (texture ??= foundry.canvas.loadTexture(icon));
        if (!image || !wanted.has(target) || target.destroyed || markers.has(target)) return;
        const sprite = new PIXI.Sprite(image);
        sprite.anchor.set(0.5);
        sprite.tint = privateTint;
        sprite.eventMode = "none";
        positionMarker(target, sprite);
        markers.set(target, sprite);
        target.addChild(sprite);
    } finally {
        loading.delete(target);
    }
}

function reconcileMarkers() {
    wanted = new Set();
    if (mode === "private" && canvas.ready) {
        for (const source of canvas.tokens.controlled) {
            for (const effect of source.actor?.effects ?? []) {
                const visual = vexVisual(effect);
                if (!effect.active || visual?.source !== source.document.uuid) continue;
                const target = targetFor(visual);
                if (target) wanted.add(target);
            }
        }
    }
    for (const [target, sprite] of markers) {
        if (!wanted.has(target) || sprite.destroyed || sprite.parent !== target) removeMarker(target);
    }
    for (const target of wanted) {
        if (!markers.has(target)) void addMarker(target).catch(reportError);
    }
}

function playPulse(effect) {
    const target = effect.active && targetFor(vexVisual(effect));
    if (!target?.visible || (target.document.hidden && !game.user.isGM) || typeof globalThis.Sequence !== "function") return;
    void new Sequence().effect()
        .file(icon)
        .attachTo(target, {bindVisibility: true})
        .size(Math.max(target.w, target.h) * 1.3)
        .tint(privateTint)
        .opacity(0.78)
        .duration(650)
        .scaleIn(0.38, 290, {ease: "easeOutCubic"})
        .scaleOut(1.28, 320, {ease: "easeOutCubic"})
        .fadeIn(115)
        .fadeOut(320)
        .play({local: true}).catch(reportError);
}

export function configureVexVisuals(value) {
    mode = value === "off" || value === "private" && sequencerAvailable() ? value : "paired";
    for (const [event, id] of listeners) Hooks.off(event, id);
    listeners = [];
    reconcileMarkers();
    if (mode !== "private") return;
    const listen = (event, fn) => listeners.push([event, Hooks.on(event, fn)]);
    listen("canvasReady", reconcileMarkers);
    listen("canvasTearDown", () => {
        wanted.clear();
        for (const target of markers.keys()) removeMarker(target);
    });
    listen("controlToken", reconcileMarkers);
    listen("drawToken", token => {
        if (canvas.ready && (token.controlled || wanted.has(token) || canvas.tokens.controlled.length)) reconcileMarkers();
    });
    listen("destroyToken", token => {
        wanted.delete(token);
        removeMarker(token);
    });
    listen("refreshToken", (token, flags) => {
        if (flags.refreshSize && markers.has(token)) positionMarker(token, markers.get(token));
    });
    listen("updateActiveEffect", (effect, change) => {
        if (vexVisual(effect)?.viewer !== game.user.id) return;
        reconcileMarkers();
        if (change.flags?.[moduleId]?.[flag]?.viewer === game.user.id) playPulse(effect);
    });
    listen("deleteActiveEffect", effect => {
        if (vexVisual(effect)?.viewer === game.user.id) reconcileMarkers();
    });
}

Hooks.once("cprReady", wrapVex);
Hooks.once("ready", wrapVex);
