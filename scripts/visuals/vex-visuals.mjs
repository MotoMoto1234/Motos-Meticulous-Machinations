let moduleId = "motos-meticulous-machinations";
let flag = "weaponMasteryVex";
let icon = "icons/svg/target.svg";
let palette = ["#ffd375", "#70edff", "#ff8b91", "#bda0ff", "#9bef80", "#f49de7", "#80b4ff", "#ffad76"];
let privateTint = "#70edff";
let markers = new Map();
let claimed = new WeakSet();
let mode = "paired";
let listeners = [];

let vexVisual = effect => effect.flags?.[moduleId]?.[flag];
let reportError = error => console.warn("Machinations Vex visual failed", error);

export function sequencerAvailable() {
    return chrisPremades.utils.animationUtils.sequencerCheck();
}

function sourceTint(uuid) {
    let hash = 0;
    for (let char of uuid) hash = (31 * hash + char.charCodeAt(0)) >>> 0;
    return palette[hash % palette.length];
}

function viewerFor(actor) {
    if (!game.user.isGM && actor.testUserPermission(game.user, "OWNER")) return game.user.id;
    let owner = chrisPremades.utils.socketUtils.firstOwner(actor);
    return owner?.active && !owner.isGM ? owner.id : game.user.id;
}

async function decorateVex(effect, workflow, target) {
    let source = workflow.token.document.uuid;
    let {effectUtils, genericUtils} = chrisPremades.utils;
    if (mode === "private") {
        let visual = {source, target: target.document.uuid, viewer: viewerFor(workflow.actor)};
        await genericUtils.update(effect, {[`flags.${moduleId}.${flag}`]: visual});
        return;
    }
    let tint = sourceTint(source);
    await genericUtils.update(effect, {
        name: game.i18n.format("MMM.WeaponMastery.VexFrom", {name: workflow.token.name}),
        img: icon, tint
    });
    // D&D 5e blocks deletion of a parent with dependents when no GM is active.
    if (!target.actor.effects.has(effect.id) || !game.users.activeGM) return;
    let marker = await effectUtils.createEffect(workflow.actor, {
        name: game.i18n.format("MMM.WeaponMastery.VexAgainst", {name: target.name}),
        img: icon, tint, origin: effect.uuid, transfer: false,
        duration: effect.toObject().duration, changes: [],
        flags: {dnd5e: {dependentOn: effect.uuid}, dae: {stackable: "multi"}}
    }, {animate: false});
    if (marker && !target.actor.effects.has(effect.id) && fromUuidSync(marker.uuid)) {
        await genericUtils.remove(marker);
    }
}

Hooks.once("cprReady", () => {
    let api = chrisPremades.utils.macroUtils;
    let original = api.getMacro("vexMastery", "modern");
    if (typeof original?.masteryMacro !== "function") return;
    api.registerMacros([{
        ...original, identifier: "vexMastery", rules: "modern",
        async masteryMacro(args) {
            let {workflow} = args;
            let target = workflow.targets.first();
            if (mode === "off" || !workflow.token?.document || !target?.actor) return original.masteryMacro(args);
            let before = new Set(target.actor.effects.keys());
            let result = await original.masteryMacro(args);
            if (mode === "off") return result;
            try {
                let effect = target.actor.effects.find(candidate =>
                    !before.has(candidate.id) && candidate.active && !claimed.has(candidate) &&
                    candidate.origin === workflow.item.uuid &&
                    candidate.flags["chris-premades"]?.specialDuration?.includes("attackedBySource") &&
                    candidate.changes.some(change => change.key === "flags.midi-qol.grants.advantage.attack.all" &&
                        change.value === `workflow.token.id === "${workflow.token.id}"`));
                if (effect) {
                    claimed.add(effect);
                    await decorateVex(effect, workflow, target);
                }
            } catch (error) {
                reportError(error);
            }
            return result;
        }
    }]);
});

function removeMarker(target) {
    let sprite = markers.get(target)?.sprite;
    markers.delete(target);
    if (!sprite || sprite.destroyed) return;
    sprite.parent?.removeChild(sprite);
    sprite.destroy();
}

function positionMarker(target, sprite) {
    let size = Math.max(14, Math.min(canvas.grid.size * 0.28, 28));
    sprite.width = size;
    sprite.height = size;
    sprite.position.set(target.w / 2, -size * 0.6);
}

async function addMarker(target, entry) {
    let image;
    try {
        image = await foundry.canvas.loadTexture(icon);
    } finally {
        entry.loading = false;
    }
    if (!image || target.destroyed || markers.get(target) !== entry) return;
    let sprite = new PIXI.Sprite(image);
    sprite.anchor.set(0.5);
    sprite.tint = privateTint;
    sprite.eventMode = "none";
    positionMarker(target, sprite);
    target.addChild(sprite);
    entry.sprite = sprite;
}

function refreshMarker(target) {
    let pending = false;
    let selected = false;
    for (let effect of target.actor?.effects ?? []) {
        let visual = vexVisual(effect);
        if (visual?.viewer !== game.user.id || visual.target !== target.document.uuid || !effect.active) continue;
        pending = true;
        if (fromUuidSync(visual.source)?.object?.controlled) {
            selected = true;
            break;
        }
    }
    let entry = markers.get(target);
    if (!pending) {
        if (entry) removeMarker(target);
        return;
    }
    if (!selected) {
        if (entry?.sprite || entry?.loading) removeMarker(target);
        if (!markers.has(target)) markers.set(target, {});
        return;
    }
    if (entry?.loading || (entry?.sprite?.parent === target && !entry.sprite.destroyed)) return;
    if (entry?.sprite) removeMarker(target);
    entry = {loading: true};
    markers.set(target, entry);
    void addMarker(target, entry).catch(reportError);
}

function restoreMarkers() {
    if (canvas.ready) for (let token of canvas.tokens.placeables) refreshMarker(token);
}

function clearMarkers() {
    for (let target of markers.keys()) removeMarker(target);
}

function playPulse(target) {
    if (!target.visible || (target.document.hidden && !game.user.isGM)) return;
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

function refreshEffect(effect, change) {
    let visual = vexVisual(effect);
    if (!canvas.ready || visual?.viewer !== game.user.id) return;
    let target = fromUuidSync(visual.target)?.object;
    if (!target || target.destroyed || target.document.parent !== canvas.scene) return;
    refreshMarker(target);
    if (effect.active && change?.flags?.[moduleId]?.[flag]?.viewer === game.user.id) playPulse(target);
}

export function configureVexVisuals(value) {
    let next = value === "off" || value === "private" && sequencerAvailable() ? value : "paired";
    if (mode === next) return;
    mode = next;
    for (let [event, id] of listeners) Hooks.off(event, id);
    listeners = [];
    clearMarkers();
    if (mode !== "private") return;
    let listen = (event, fn) => listeners.push([event, Hooks.on(event, fn)]);
    listen("canvasReady", restoreMarkers);
    listen("canvasTearDown", clearMarkers);
    listen("controlToken", () => {
        for (let target of [...markers.keys()]) refreshMarker(target);
    });
    listen("drawToken", token => {
        if (canvas.ready && !token.isPreview) refreshMarker(token);
    });
    listen("destroyToken", removeMarker);
    listen("refreshToken", (token, flags) => {
        if (!flags.refreshSize) return;
        let sprite = markers.get(token)?.sprite;
        if (sprite) positionMarker(token, sprite);
    });
    listen("updateActiveEffect", refreshEffect);
    listen("deleteActiveEffect", effect => refreshEffect(effect));
    restoreMarkers();
}
