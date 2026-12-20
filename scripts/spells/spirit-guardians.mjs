import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {sceneFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";

let scope = "motos-meticulous-machinations";
let guardians = new Map();
let saves = Promise.resolve();
let speeds = Promise.resolve();

function state(effect) {
    return effect.flags[scope]?.spiritGuardians;
}

function gm(scene) {
    return game.users.activeGM?.isSelf && scene === canvas.scene;
}

function sourceOf(effect) {
    let data = state(effect);
    let source = canvas.scene?.tokens.get(data.tokenId);
    if (!effect.active || source?.uuid !== data.tokenUuid || !source.actor?.effects.has(effect.id) ||
        !source.actor.effects.get(data.concentrationId)?.active) return;
    return source;
}

function turnKey(combat = game.combat, turn = combat?.current) {
    if (!turn?.round || !turn.combatantId || (combat.scene && combat.scene !== canvas.scene)) return null;
    return [combat.id, turn.round, turn.combatantId].join(":");
}

function eligible(source, target) {
    return source !== target && ["npc", "character"].includes(target.actor?.type)
        && source.disposition !== target.disposition && !target.actor.statuses.has("dead");
}

function points(token, position = token._source) {
    let grid = token.parent.grid;
    if (grid.isGridless) {
        let center = token.getCenterPoint(position);
        let width = Math.max(1, Math.ceil(position.width));
        let height = Math.max(1, Math.ceil(position.height));
        let result = [];
        for (let x = 0; x < width; x++) for (let y = 0; y < height; y++) {
            result.push({x: center.x + (x - (width - 1) / 2) * grid.size,
                y: center.y + (y - (height - 1) / 2) * grid.size, elevation: center.elevation});
        }
        return result;
    }
    return token.getOccupiedGridSpaceOffsets(position).map(offset => ({
        ...grid.getCenterPoint(offset), elevation: position.elevation
    }));
}

function within(scene, a, b, radius) {
    let grid = scene.grid;
    let reach = grid.size * (radius / grid.distance + 1);
    if (Math.abs(a.x - b.x) > reach || Math.abs(a.y - b.y) > reach) return false;
    if (grid.measurePath([a, b]).distance > radius + 1e-6) return false;
    return (a.x === b.x && a.y === b.y) ||
        !CONFIG.Canvas.polygonBackends.move.testCollision(a, b, {type: "move", mode: "any"});
}

function inside(scene, moving, fixed, radius) {
    return moving.some(a => fixed.some(b => within(scene, a, b, radius)));
}

function gridlessCrossing(scene, start, end, fixed, radius) {
    let scale = scene.grid.size / scene.grid.distance;
    return end.some((b, index) => {
        let a = start[index];
        if (!a) return false;
        let x = b.x - a.x, y = b.y - a.y, z = (b.elevation - a.elevation) * scale;
        let lengthSquared = x * x + y * y + z * z;
        if (!lengthSquared) return false;
        return fixed.some(p => {
            let t = ((p.x - a.x) * x + (p.y - a.y) * y + (p.elevation - a.elevation) * scale * z) / lengthSquared;
            return t > 0 && t < 1 && within(scene, {
                x: a.x + t * x, y: a.y + t * y, elevation: a.elevation + t * z / scale
            }, p, radius);
        });
    });
}

function enters(scene, path, fixed, radius) {
    let previous = path[0].points;
    let wasInside = inside(scene, previous, fixed, radius);
    for (let step of path.slice(1)) {
        let nowInside = inside(scene, step.points, fixed, radius);
        if (!wasInside && (nowInside || (scene.grid.isGridless && !step.jump &&
            gridlessCrossing(scene, previous, step.points, fixed, radius)))) return true;
        wasInside = nowInside;
        previous = step.points;
    }
    return false;
}

function covers(source, target) {
    return eligible(source, target) && inside(source.parent, points(source), points(target), sceneFeet(source.parent, 15));
}

function report(error) {
    console.error("MMM Spirit Guardians", error);
    ui.notifications.error("Spirit Guardians could not finish an update. Check the console and use Manual Save if needed.");
}

function refreshSpeed(scene, targets, departedActor) {
    let actors = new Set(targets.map(t => t.actor).filter(Boolean));
    if (departedActor) actors.add(departedActor);
    speeds = speeds.then(async () => {
        if (!gm(scene)) return;
        let sources = Array.from(guardians.values(), sourceOf).filter(Boolean);
        for (let actor of actors) {
            let slowed = sources.length && actor.getDependentTokens({scenes: scene, linked: true})
                .some(t => scene.tokens.has(t.id) && sources.some(s => covers(s, t)));
            let effect = actor.effects.find(e => e.flags[scope]?.spiritGuardiansSlow === scene.id);
            if (effect && !slowed) await effect.delete().catch(report);
            if (!effect && slowed) {
                await chrisPremades.utils.effectUtils.createEffect(actor, {
                    name: "Spirit Guardians • Half Speed",
                    img: "icons/magic/defensive/shield-barrier-blades-teal.webp",
                    changes: [{key: "system.attributes.movement.all", mode: 0, value: "/2", priority: 40}],
                    flags: {[scope]: {spiritGuardiansSlow: scene.id}}
                }, {animate: false}).catch(report);
            }
        }
    }).catch(report);
    return speeds;
}

function recorded(effect, turn, id) {
    let data = state(effect);
    return turn && [data.history, data.manual].some(rows => rows?.some(row => row.turn === turn && row.ids.includes(id)));
}

async function remember(effect, turn, ids, field) {
    if (!turn || !ids.length || !effect.parent.effects.has(effect.id)) return;
    let rows = state(effect)[field] ?? [];
    let previous = rows.find(row => row.turn === turn)?.ids ?? [];
    let entry = {turn, ids: [...new Set([...previous, ...ids])]};
    await effect.setFlag(scope, "spiritGuardians." + field, [entry, ...rows.filter(row => row.turn !== turn)].slice(0, 3));
}

function completed(workflow) {
    if (!workflow || workflow.aborted) return [];
    return (workflow.saveDisplayData ?? []).filter(row => row.saveClass === "success" || row.saveClass === "failure")
        .map(row => row.id);
}

function requestSaves(effect, targets, turn) {
    if (!targets.length) return saves;
    saves = saves.then(async () => {
        let source = sourceOf(effect);
        if (!source || !gm(source.parent)) return;
        let data = state(effect);
        let remaining = targets.filter(t => t.object && t.parent.tokens.has(t.id) && MidiQOL.isTargetable(t.object) && eligible(source, t) &&
            !Array.from(guardians.values()).some(other => sourceOf(other)?.disposition === source.disposition &&
                recorded(other, turn, t.id)));
        if (!remaining.length) return;
        let item = source.actor.items.get(data.itemId);
        let {activityUtils, workflowUtils} = chrisPremades.utils;
        let activity = item && activityUtils.getActivityByIdentifier(item, "spiritGuardiansDamage", {strict: true});
        if (!activity) throw new Error("Missing Spirit Guardians damage activity");
        let roll = activityUtils.withChangedDamage(activity, "", [data.damageType]);
        let workflow = await workflowUtils.syntheticActivityDataRoll(roll, item, source.actor, remaining.map(t => t.object), {
            atLevel: data.level, config: {concentration: {begin: false}, scaling: data.level - item.system.level},
            options: {ignoreUserTargets: true, proceedChecks: {checkComponents: false},
                workflowOptions: {targetConfirmation: "none", noProvokeReaction: true}}
        });
        let ids = completed(workflow);
        await remember(effect, turn, ids, "history");
        if (ids.length < remaining.length) ui.notifications.warn("Spirit Guardians did not resolve every target. Check the chat card before using Manual Save.");
    }).catch(report);
    return saves;
}

function strongestFirst() {
    return [...guardians.values()].sort((a, b) => state(b).level - state(a).level || state(b).dc - state(a).dc);
}

Hooks.on("moveToken", (token, movement, options) => {
    let scene = token.parent;
    if (!guardians.size || !gm(scene) || !token.actor) return;
    let radius = sceneFeet(scene, 15);
    let turn = turnKey();
    let path = [movement.origin, ...movement.passed.waypoints].map(p => ({
        points: points(token, p), jump: CONFIG.Token.movement.actions[p.action]?.teleport
    }));
    let all = false;
    for (let effect of strongestFirst()) {
        let source = sourceOf(effect);
        if (!source) continue;
        let movingSource = source === token;
        all ||= movingSource;
        if (options.isUndo) continue;
        let targets = movingSource ? scene.tokens.contents : [token];
        requestSaves(effect, targets.filter(t => eligible(source, t) &&
            enters(scene, path, points(movingSource ? t : source), radius)), turn);
    }
    return Promise.all([saves, refreshSpeed(scene, all ? scene.tokens.contents : [token])]);
});

Hooks.on("combatTurnChange", (combat, previous, current) => {
    if (!guardians.size || !gm(combat.scene ?? canvas.scene) || !previous?.tokenId || !previous.round) return;
    if (current.round < previous.round || (current.round === previous.round && current.turn <= previous.turn)) return;
    let target = canvas.scene.tokens.get(previous.tokenId);
    if (!target) return;
    for (let effect of strongestFirst()) {
        let source = sourceOf(effect);
        if (source && covers(source, target)) requestSaves(effect, [target], turnKey(combat, previous));
    }
    return saves;
});

function refreshScene(scene) {
    if (scene && gm(scene)) return refreshSpeed(scene, scene.tokens.contents);
}

Hooks.on("canvasReady", () => {
    guardians.clear();
    for (let token of canvas.scene.tokens) {
        for (let effect of token.actor?.effects ?? []) {
            if (state(effect)?.tokenUuid === token.uuid) guardians.set(effect.uuid, effect);
        }
    }
    return refreshScene(canvas.scene);
});

Hooks.on("canvasTearDown", () => {
    if (!guardians.size) return;
    guardians.clear();
    let scene = canvas.scene;
    if (!scene || !gm(scene)) return;
    let actors = new Set(scene.tokens.filter(t => t.actorLink && t.actor).map(t => t.actor));
    speeds = speeds.then(async () => {
        for (let actor of actors) {
            let slow = actor.effects.find(e => e.flags[scope]?.spiritGuardiansSlow === scene.id);
            if (slow) await slow.delete().catch(report);
        }
    }).catch(report);
    return speeds;
});

Hooks.on("createActiveEffect", effect => {
    if (!state(effect) || effect.parent?.documentName !== "Actor") return;
    let source = sourceOf(effect);
    if (!source) return;
    guardians.set(effect.uuid, effect);
    if (!gm(source.parent)) return;
    requestSaves(effect, source.parent.tokens.filter(t => covers(source, t)), turnKey());
    return Promise.all([saves, refreshScene(source.parent)]);
});

Hooks.on("updateActiveEffect", (effect, changes) => {
    if (changes.disabled === undefined || !state(effect)) return;
    if (effect.active && sourceOf(effect)) guardians.set(effect.uuid, effect);
    if (guardians.has(effect.uuid)) return refreshScene(canvas.scene);
});

Hooks.on("deleteActiveEffect", effect => {
    if (guardians.delete(effect.uuid)) return refreshScene(canvas.scene);
});

Hooks.on("createToken", token => {
    if (guardians.size && gm(token.parent)) return refreshSpeed(token.parent, [token]);
});

Hooks.on("updateToken", (token, change) => {
    if (guardians.size && ["disposition", "width", "height"].some(key => key in change)) return refreshScene(token.parent);
});

Hooks.on("deleteToken", async token => {
    if (!guardians.size || token.parent !== canvas.scene) return;
    for (let effect of Array.from(guardians.values())) {
        if (state(effect).tokenUuid !== token.uuid) continue;
        guardians.delete(effect.uuid);
        if (gm(token.parent) && token.actorLink && effect.parent.effects.has(effect.id)) await effect.delete();
    }
    if (gm(token.parent)) await refreshSpeed(token.parent, token.parent.tokens.contents, token.actorLink && token.actor);
});

async function chooseDamage(actor, concentration) {
    let {actorUtils, genericUtils} = chrisPremades.utils;
    let alignment = actorUtils.getAlignment(actor) ?? "";
    let matches = key => alignment.includes(genericUtils.translate("CHRISPREMADES.Alignment." + key).toLowerCase());
    if (matches("Evil") || /^(le|ne|ce)$/.test(alignment.trim())) return "necrotic";
    if (matches("Good") || matches("Neutral") || /^(lg|ng|cg|ln|n|tn|cn)$/.test(alignment.trim())) return "radiant";
    let content = `<section style="padding:16px;border:1px solid #dfc18c;border-radius:12px;background:linear-gradient(120deg,#183652,#231837);color:#fcf6df;line-height:1.5">
        <h2 style="color:#ffe3ac;border:0;margin:0 0 8px"><i class="fa-solid fa-feather"></i> Who answers the prayer?</h2>
        <p>Choose the guardians that will circle <strong>${foundry.utils.escapeHTML(actor.name)}</strong> for this casting.</p>
        <p><strong style="color:#ffdf94">Angelic or fey</strong> spirits deal Radiant damage for good or neutral casters.</p>
        <p><strong style="color:#e3bcff">Fiendish</strong> spirits deal Necrotic damage for evil casters.</p>
    </section>`;
    let choice = await buttons(promptSession(actor, () => actor.effects.has(concentration.id)),
        "Spirit Guardians", content, [["Radiant", "radiant"], ["Necrotic", "necrotic"]]);
    return choice === "necrotic" ? choice : "radiant";
}

async function animate(item, token, effect) {
    let {itemUtils, animationUtils} = chrisPremades.utils;
    let config = key => itemUtils.getConfig(item, key);
    if (config("playAnimation") === false || !globalThis.Sequence) return;
    let color = config("color") || "blueyellow";
    let variation = config("variation") || "ring";
    if (animationUtils.jb2aCheck() === "free") {
        color = "blueyellow";
        variation = "ring";
    } else if (color === "random") {
        let colors = item.flags["chris-premades"].customConfig.find(c => c.value === "color").options
            .map(c => c.value).filter(value => value !== "random");
        color = colors[Math.floor(Math.random() * colors.length)];
    }
    let key = "jb2a.spirit_guardians." + color + "." + variation;
    if (!Sequencer.Database.entryExists(key)) return ui.notifications.warn("Spirit Guardians could not find " + key);
    let size = token.document.width + 2 * sceneFeet(token.document.parent, 15) / token.document.parent.grid.distance;
    let visual = new Sequence().effect().origin(effect.uuid).file(key).size(size, {gridUnits: true})
        .attachTo(token, {bindAlpha: true}).fadeIn(300).fadeOut(300).persist().tieToDocuments([effect, token.document]);
    let sound = config("sound");
    if (sound) new Sequence().sound().file(sound).play().catch(error => console.warn("Spirit Guardians sound", error));
    await visual.play();
}

async function cast({workflow}) {
    if (workflow.aborted || workflow.mmmGuardiansCreated || !workflow.token) return;
    workflow.mmmGuardiansCreated = true;
    let {item, token, actor} = workflow;
    let {effectUtils, workflowUtils, itemUtils} = chrisPremades.utils;
    let concentration = effectUtils.getConcentrationEffect(actor, item);
    if (!concentration) return ui.notifications.warn("Spirit Guardians needs concentration to track movement. Manual Save remains available.");
    let damageType = await chooseDamage(actor, concentration);
    if (!actor.effects.has(concentration.id) || !token.document.parent.tokens.has(token.id)) return;
    let data = {tokenId: token.id, tokenUuid: token.document.uuid, itemId: item.id, concentrationId: concentration.id,
        damageType, level: workflowUtils.getCastLevel(workflow), dc: itemUtils.getSaveDC(item)};
    let effect = await effectUtils.createEffect(actor, {
        name: item.name, img: item.img, duration: itemUtils.convertDuration(item),
        flags: {[scope]: {spiritGuardians: data}}
    }, {concentrationItem: item, identifier: "mmmSpiritGuardiansAura", rules: "modern", interdependent: true, animate: false});
    if (!effect) return;
    if (game.users.activeGM?.viewedScene !== token.document.parent.id) {
        ui.notifications.warn("Spirit Guardians needs the active GM on this scene for automatic saves. Use Manual Save for missed targets.");
    }
    await animate(item, token, effect).catch(error => console.warn("Spirit Guardians animation", error));
}

function prepareManual({activity, token, config, dialog}) {
    let effect = token?.actor.effects.find(e => e.active && state(e)?.tokenUuid === token.document.uuid &&
        state(e).itemId === activity.item.id);
    config.consume = false;
    config.concentration = {begin: false};
    config.midiOptions ??= {};
    config.midiOptions.proceedChecks ??= {};
    config.midiOptions.proceedChecks.checkComponents = false;
    if (!effect) return;
    let {level, damageType} = state(effect);
    if (activity.item !== token.actor.items.get(activity.item.id)) {
        activity.item.updateSource({[`flags.dnd5e.last.${activity.id}.damageType.0`]: damageType});
    }
    let slot = chrisPremades.utils.actorUtils.getEquivalentSpellSlotName(token.actor, level);
    if (slot) config.spell = {...config.spell, slot};
    config.scaling = level - activity.item.system.level;
    dialog.configure = false;
    if (config.workflow) config.workflow.mmmGuardiansManual = {effect, turn: turnKey()};
}

async function finishManual({workflow}) {
    let request = workflow.mmmGuardiansManual;
    if (request) await remember(request.effect, request.turn, completed(workflow), "manual");
}

registerItemMacros({
    identifier: "mmmSpiritGuardians", name: "Spirit Guardians",
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: cast, activities: ["spiritGuardians"]},
        {pass: "preTargeting", priority: 50, macro: prepareManual, activities: ["spiritGuardiansManual"]},
        {pass: "rollFinished", priority: 50, macro: finishManual, activities: ["spiritGuardiansManual"]}
    ]}
});
