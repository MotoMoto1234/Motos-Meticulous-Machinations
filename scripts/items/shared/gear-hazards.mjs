import {registerItemMacros} from "./register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {ask, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {animate, banner, choose, cpr, exclusive, field, mod, owned, remove, state, update, utils, warn} from "./adventuring-gear.mjs?mmm=c2c558221e75cd487e16";

let hazard = region => state(region).hazard;
let running = new Map();

function withinReach(token, center, elevation) {
    let scene = token.document.parent;
    if (canvas.scene !== scene || !canvas.dimensions.sceneRect.contains(center.x, center.y)) return false;
    let start = {x: token.center.x, y: token.center.y, elevation: token.document.elevation};
    for (let [axis, size] of [["x", token.w], ["y", token.h]]) {
        let offset = Math.max(0, size - canvas.grid.size) / 2;
        start[axis] = Math.clamp(center[axis], start[axis] - offset, start[axis] + offset);
    }
    return canvas.grid.measurePath([start, {...center, elevation}]).distance <= sceneFeet(scene, 5) &&
        !token.checkCollision(center, {origin: token.center, type: "move", mode: "any"});
}

export async function place(w, cost) {
    let {item, token} = w;
    if (!token || item.system.quantity < cost) return warn("Select a token carrying at least " + cost + " " + item.name + ".");
    let scene = token.document.parent;
    let size = sceneFeet(scene, 5);
    let valid = () => owned(item) && item.system.quantity >= cost && canvas.scene === scene && token.document.object === token;
    let session = {...promptSession(w.actor, valid), userId: game.user.id};
    let center = await ask(session, {title: item.name, reaction: banner(item),
        content: "<p>Choose a level square within 5 feet. Placing it spends <strong>" + cost + "</strong> from your stack.</p>",
        point: {sceneId: scene.id, size, label: item.name, icon: item.img}});
    if (!valid() || !Number.isFinite(center?.x) || !Number.isFinite(center?.y)) return;
    let elevation = token.document.elevation;
    let width = size * scene.grid.size / scene.grid.distance;
    let x = center.x - width / 2, y = center.y - width / 2;
    if (!withinReach(token, center, elevation) || !canvas.dimensions.sceneRect.contains(x, y) ||
        !canvas.dimensions.sceneRect.contains(x + width - 1, y + width - 1)) return warn("That square is out of reach.");
    let type = state(item).gear;
    await exclusive(item, async () => {
        if (!valid()) return;
        let [region] = await utils().regionUtils.createRegions([{name: item.name, visibility: CONST.REGION_VISIBILITY.ALWAYS,
            shapes: [{type: "rectangle", x, y, width, height: width, rotation: 0}],
            elevation: {bottom: elevation, top: elevation + sceneFeet(scene, 1)},
            color: type === "oil" ? "#ad7927" : "#899ba5",
            flags: {[cpr]: {macros: {region: ["mmmGearHazard"]}, castData: {castLevel: 0, saveDC: 15}},
                [mod]: {hazard: {type, source: item.uuid}}}}], scene);
        if (!region) return;
        try {
            if (!valid()) return await remove(region);
            await update(item, {"system.quantity": item.system.quantity - cost});
        } catch (error) {
            await remove(region);
            throw error;
        }
        animate(w, center);
    });
}

function centerOf(region) {
    let {x, y, width, height} = region.shapes[0];
    return {x: x + width / 2, y: y + height / 2};
}

function adjacent(w, region, type) {
    let h = hazard(region);
    return h?.type === type && !h.expires && !h.recoverAt && region.parent.regions.has(region.id) &&
        (type !== "caltrops" || h.source === w.item.uuid) && withinReach(w.token, centerOf(region), region.elevation.bottom);
}

export async function selectSquare(w, type) {
    let regions = w.token?.document.parent.regions.filter(r => adjacent(w, r, type)) ?? [];
    if (!regions.length) return warn("No eligible square is within reach.");
    let recovering = type === "caltrops";
    let id = await choose(w, recovering ? "Gather 20 caltrops over the next 10 minutes?" : "Set a pool of oil alight?",
        regions.map(region => {
            let point = centerOf(region);
            let direction = [point.y < w.token.center.y ? "N" : point.y > w.token.center.y ? "S" : "",
                point.x < w.token.center.x ? "W" : point.x > w.token.center.x ? "E" : ""].join("") || "Here";
            return [(recovering ? "Gather" : "Ignite") + " · " + direction + " (" + Math.round(point.x) + ", " + Math.round(point.y) + ")", region.id];
        }));
    let region = regions.find(r => r.id === id);
    if (!region || !adjacent(w, region, type)) return;
    if (recovering) {
        await update(region, {[field("hazard.recoverAt")]: game.time.worldTime + 600, name: "Gathering Caltrops"});
    } else {
        let combat = game.combat;
        let end = combat?.started ? {id: combat.id, round: combat.round + 2, turn: combat.turn} : null;
        await update(region, {name: "Burning Oil", color: "#ff591c", [field("hazard.end")]: end,
            [field("hazard.expires")]: game.time.worldTime + 12});
    }
    animate(w, centerOf(region));
}

function past(end, round, turn) {
    return round > end.round || (round === end.round && turn > end.turn);
}

async function expose({entity: region, token, previousRound, previousTurn}, ending) {
    let h = hazard(region);
    if (!token?.actor || !h || !region.parent.regions.has(region.id)) return;
    let oil = h.type === "oil";
    if (oil ? !h.expires : ending) return;
    let combat = game.combat;
    let round = ending ? previousRound : combat?.round, turn = ending ? previousTurn : combat?.turn;
    if (oil && (combat?.started && h.end?.id === combat.id ? past(h.end, round, turn) : game.time.worldTime >= h.expires)) return;
    let stamp = combat?.started ? [combat.id, round, turn].join(".") : null;
    let key = region.uuid + "/" + token.document.id;
    if (running.has(key)) return running.get(key);
    if (stamp && h.hits?.[token.document.id] === stamp) return;
    let apply = async () => {
        let activity;
        if (!oil) {
            let source = await fromUuid(h.source);
            activity = source?.system.activities.get("addCaltroSave1II");
            if (!activity) return warn("The Caltrops source item is missing.");
        }
        if (stamp) await update(region, {[field("hazard.hits." + token.document.id)]: stamp});
        if (oil) return utils().workflowUtils.applyDamage([token], 5, "fire");
        await utils().workflowUtils.completeActivityUse(activity, {consume: false, midiOptions: {
            targetUuids: [token.document.uuid], ignoreUserTargets: true,
            workflowOptions: {targetConfirmation: "none", allowIncapacitated: true}}}, {configure: false});
    };
    running.set(key, apply());
    try { await running.get(key); }
    finally { running.delete(key); }
}

registerItemMacros({identifier: "mmmGearHazard", name: "Caltrops and Oil",
    region: ["enter", "passedThrough", "turnEnd"].map(pass => ({pass, priority: 50,
        macro: ({trigger}) => expose(trigger, pass === "turnEnd")}))});

async function cleanup() {
    if (!game.users.activeGM?.isSelf) return;
    for (let scene of game.scenes) for (let region of scene.regions) {
        let h = hazard(region);
        if (!h) continue;
        let combat = h.end && game.combats.get(h.end.id);
        if (h.recoverAt && h.recoverAt <= game.time.worldTime) {
            await exclusive(region, async () => {
                let item = await fromUuid(h.source);
                if (!item || !scene.regions.has(region.id)) return;
                await remove(region);
                await update(item, {"system.quantity": item.system.quantity + 20});
            });
        } else if (h.expires && (combat?.started ? past(h.end, combat.round, combat.turn) : game.time.worldTime >= h.expires)) {
            await exclusive(region, async () => {
                let last = combat?.previous;
                if (last?.round === h.end?.round && last?.turn === h.end?.turn && last?.tokenId) {
                    let token = scene.tokens.get(last.tokenId);
                    if (token?.regions.has(region)) await expose({entity: region, token: token.object,
                        previousRound: last.round, previousTurn: last.turn}, true);
                }
                if (scene.regions.has(region.id)) await remove(region);
            });
        }
    }
}

for (let hook of ["updateWorldTime", "updateCombat", "deleteCombat", "ready"]) Hooks.on(hook, cleanup);
