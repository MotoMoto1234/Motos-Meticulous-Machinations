import {convertDistance, feetLabel, lengthUnit} from "../lib/utilities/distance.mjs?mmm=2fbf96c57a942fd1079a";
import {ask, buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=2fbf96c57a942fd1079a";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=2fbf96c57a942fd1079a";
import {confirmGMAction, ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=2fbf96c57a942fd1079a";
import {isHealingShot} from "../items/uncommon/shared/healing-arrow.mjs?mmm=2fbf96c57a942fd1079a";
import {shiftRulerBudget, shiftRulerStyle} from "../classes/fighter/tactical-shift.mjs?mmm=2fbf96c57a942fd1079a";

let moduleId = "motos-meticulous-machinations";
let cpr = "chris-premades";
let snapshots = new WeakMap();
let queues = new Map();
let dashed = new WeakSet();
let dashRegistered = false;

let feat = actor => actor?.items.find(item => item.flags?.[moduleId]?.charger);
let escape = value => foundry.utils.escapeHTML(String(value));
let label = (activity, key) => !!activity && activity.item?.flags?.[cpr]?.activityIdentifiers?.[key] === activity.id;
let historyOf = token => token?.document?.movementHistory ?? [];
let movementId = token => historyOf(token).at(-1)?.movementId;
let format = distance => Number(distance.toFixed(1));

function currentTurn(combatant) {
    let combat = combatant?.parent;
    return combat?.started && combat.combatant?.id === combatant.id ? `${combat.uuid}:${combat.round}:${combat.turn}` : undefined;
}

function stateOf(combatant, turn = currentTurn(combatant)) {
    let saved = combatant?.flags?.[moduleId]?.charger;
    return turn && saved?.turn === turn ? saved : {turn};
}

let feet = (distance, units) => convertDistance(distance, "ft", units);
let inFeet = (distance, units) => convertDistance(distance, units, "ft");

function isAttackAction(workflow) {
    let {item, activity} = workflow;
    if (!activity?.attack || activity.actionType !== "mwak" || workflow.AoO ||
        workflow.attackMode?.startsWith("thrown") || item?.type === "spell" ||
        (activity.effectiveActivationType ?? activity.activation?.type) !== "action") return false;
    let trigger = workflow.workflowOptions?.triggeringActivityUuid;
    return !trigger || fromUuidSync(trigger)?.item?.type !== "spell";
}

function captureAttack(workflow) {
    snapshots.delete(workflow);
    if (!isAttackAction(workflow) || !feat(workflow.actor)) return;
    let token = workflow.token;
    let combatant = token?.document?.combatant;
    let turn = currentTurn(combatant);
    let history = historyOf(token);
    if (!turn || history.length < 2) return;
    snapshots.set(workflow, {combatant, turn, history: [...history], last: history.at(-1).movementId,
        barrier: stateOf(combatant, turn).barrier});
}

let movementTypes = new Set(["walk", "fly", "climb", "swim", "burrow", "crawl", "jump"]);

function position(point, scale) {
    return [point.x, point.y, (point.elevation ?? 0) * scale];
}

let vector = (a, b) => b.map((value, index) => value - a[index]);
let dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
let squaredDistance = (a, b) => dot(vector(a, b), vector(a, b));

export function chargeDistance(history, {measure, scale = 1, target, barrier, distanceOnly = false}) {
    if (history.length < 2) return 0;
    if (distanceOnly) {
        let distance = 0;
        let path = [history[0]];
        for (let waypoint of history.slice(1)) {
            if (movementTypes.has(waypoint.action) && !waypoint.forced) {
                path.push(waypoint);
            } else {
                if (path.length > 1) distance += measure(path);
                path = [waypoint];
            }
        }
        if (path.length > 1) distance += measure(path);
        return distance;
    }
    if (!target) return 0;
    let last = history.length - 1;
    let stop = barrier ? history.findLastIndex(point => point.movementId === barrier) : 0;
    let destination = position(target, scale);
    let start = last;
    let direction;
    for (let index = last; index > Math.max(0, stop); index--) {
        let waypoint = history[index];
        if (!movementTypes.has(waypoint.action) || waypoint.forced) break;
        let from = position(history[index - 1], scale);
        let to = position(waypoint, scale);
        let segment = vector(from, to);
        let length = Math.sqrt(dot(segment, segment));
        if (!length) continue;
        if (squaredDistance(to, destination) >= squaredDistance(from, destination)) break;
        let unit = segment.map(value => value / length);
        if (dot(unit, vector(to, destination)) < -0.001) break;
        if (direction && dot(unit, direction) < 0.999) break;
        direction = unit;
        start = index - 1;
    }
    return start < last ? measure(history.slice(start)) : 0;
}

export function pushDestination(source, target, distance) {
    let scene = target.document.parent;
    if (canvas.scene !== scene || source.document.parent !== scene) return;
    let grid = canvas.grid;
    let from = target.center;
    let away = {x: from.x - source.center.x, y: from.y - source.center.y};
    let length = Math.hypot(away.x, away.y);
    if (!length || !grid.distance) return;
    let scale = grid.size / grid.distance;
    let step = grid.isGridless ? Math.min(1, distance) : grid.distance;
    for (let amount = distance; amount > 0; amount -= step) {
        let position = {
            x: from.x + (away.x * amount * scale / length) - target.w / 2,
            y: from.y + (away.y * amount * scale / length) - target.h / 2
        };
        let point = grid.isGridless ? position : grid.getSnappedPoint(position, {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
        let center = {x: point.x + target.w / 2, y: point.y + target.h / 2};
        let measured = grid.measurePath([from, center]).distance;
        if (measured <= 0 || measured > distance + 0.01 ||
            target.checkCollision(center, {origin: from, type: "move", mode: "any"})) continue;
        let bounds = canvas.dimensions.sceneRect;
        if (!bounds.contains(point.x, point.y) || !bounds.contains(point.x + target.w - 1, point.y + target.h - 1)) continue;
        let occupied = scene.tokens.some(document => {
            if (document === target.document || document.elevation !== target.document.elevation) return false;
            let width = document.width * grid.size;
            let height = document.height * grid.size;
            return document.x < point.x + target.w && document.x + width > point.x &&
                document.y < point.y + target.h && document.y + height > point.y;
        });
        if (!occupied) return point;
    }
}

function traveledToward(token, target, history, barrier, item) {
    let grid = token.document.parent.grid;
    let toward = {x: target.center.x - token.w / 2, y: target.center.y - token.h / 2, elevation: target.document.elevation};
    return chargeDistance(history, {
        measure: path => token.document.measureMovementPath(path).distance, scale: grid.size / grid.distance,
        target: toward, barrier, distanceOnly: item.flags[cpr]?.config?.chargerMovement === "distance"
    });
}

function available(workflow) {
    let plan = workflow && snapshots.get(workflow);
    if (!plan || workflow.aborted || workflow.isFumble || !isAttackAction(workflow) || isHealingShot(workflow) ||
        currentTurn(plan.combatant) !== plan.turn || stateOf(plan.combatant).used || movementId(workflow.token) !== plan.last) return;
    let item = feat(workflow.actor);
    let token = workflow.token;
    if (!item || !token) return;
    let grid = token.document.parent.grid;
    let {actorUtils} = chrisPremades.utils;
    let size = actorUtils.getSize(workflow.actor);
    let hits = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
    let eligible = [];
    for (let target of hits) {
        if (!target.actor || target === token || target.document.parent !== token.document.parent) continue;
        let traveled = traveledToward(token, target, plan.history, plan.barrier, item);
        if (traveled + 0.001 < feet(10, grid.units)) continue;
        let targetSize = actorUtils.getSize(target.actor);
        let push = Number.isInteger(size) && Number.isInteger(targetSize) && targetSize <= size + 1;
        if (hits.size === 1 || push) eligible.push({target, traveled: inFeet(traveled, grid.units), push});
    }
    return eligible.length ? {...plan, damage: hits.size === 1, eligible} : undefined;
}

async function updateTurn(sender, {combatantUuid, turn, change}) {
    let previous = queues.get(combatantUuid) ?? Promise.resolve();
    let next = previous.catch(() => {}).then(async () => {
        let combatant = await fromUuid(combatantUuid);
        if (!combatant || !ownsActor(sender, combatant.actor) || !turn || currentTurn(combatant) !== turn || !feat(combatant.actor)) return false;
        let state = stateOf(combatant, turn);
        if (change.use) {
            if (state.used || combatant.token.movementHistory.at(-1)?.movementId !== change.movement) return false;
            if (change.push) {
                let target = await fromUuid(change.push.uuid);
                let {actorUtils} = chrisPremades.utils;
                let targetSize = target?.actor && actorUtils.getSize(target.actor);
                let sourceSize = actorUtils.getSize(combatant.actor);
                let amount = change.push.feet;
                if (!Number.isFinite(amount) || amount <= 0 || amount > 10 || !target?.object || !combatant.token.object ||
                    !Number.isInteger(targetSize) || !Number.isInteger(sourceSize) ||
                    target.parent !== combatant.token.parent || target.uuid === combatant.token.uuid ||
                    target.x !== change.push.from.x || target.y !== change.push.from.y || target.elevation !== change.push.from.elevation ||
                    targetSize > sourceSize + 1) return false;
                if (!ownsActor(sender, target.actor)) {
                    let accepted = await confirmGMAction(sender, combatant.actor, `Push ${target.name} up to ${feetLabel(amount, target.parent)} with Charger`);
                    if (!accepted) return false;
                }
                if (currentTurn(combatant) !== turn || stateOf(combatant, turn).used ||
                    combatant.token.movementHistory.at(-1)?.movementId !== change.movement ||
                    target.x !== change.push.from.x || target.y !== change.push.from.y || target.elevation !== change.push.from.elevation) return false;
                let item = feat(combatant.actor);
                let units = target.parent.grid.units;
                if (!item || traveledToward(combatant.token.object, target.object, combatant.token.movementHistory,
                    state.barrier, item) + 0.001 < feet(10, units)) return false;
                let to = pushDestination(combatant.token.object, target.object, feet(amount, units));
                if (!to) return false;
                await combatant.setFlag(moduleId, "charger", {...state, used: true});
                try {
                    let moved = await target.move({...to, action: "displace"}, {constrainOptions: {ignoreCost: true}});
                    if (moved && (target.x !== change.push.from.x || target.y !== change.push.from.y)) return true;
                } catch (error) {
                    console.warn("Machinations Charger push failed", error);
                }
                await combatant.setFlag(moduleId, "charger", state);
                return false;
            }
            await combatant.setFlag(moduleId, "charger", {...state, used: true});
            return true;
        }
        let updated = {...state, barrier: change.barrier ?? null};
        if (change.dash) updated.dashes = (state.dashes ?? 0) + 1;
        await combatant.setFlag(moduleId, "charger", updated);
        return true;
    });
    queues.set(combatantUuid, next);
    try {return await next;}
    finally {if (queues.get(combatantUuid) === next) queues.delete(combatantUuid);}
}

async function changeTurn(combatant, turn, change) {
    let gm = game.users.activeGM;
    try {
        let data = {combatantUuid: combatant.uuid, turn, change};
        if (gm && gm.id !== game.user.id) return await requestUser(gm.id, "chargerTurn", data);
        return await updateTurn(game.user, data);
    } catch (error) {
        console.error("Machinations could not update Charger", error);
        return false;
    }
}

function panel(title, body) {
    return `<section style="margin-bottom:12px;padding:14px 16px;border:1px solid #dbac66;border-radius:10px;background:linear-gradient(135deg,#40251e,#262430);color:#fff0d9;line-height:1.5;overflow-wrap:anywhere">
        <h2 style="color:#ffce88;margin:0 0 5px;border:0">${title}</h2><p style="margin:0">${body}</p>
    </section>`;
}

async function chooseCharge({workflow}) {
    let plan = available(workflow);
    if (!plan) return "0";
    let valid = () => Boolean(available(workflow));
    let session = promptSession(workflow.actor, valid);
    let entry = plan.eligible[0];
    if (plan.eligible.length > 1) {
        let target = await buttons(session, "Charger", panel("Choose the Creature", "Select a creature hit by the charge."),
            plan.eligible.map((option, index) => [escape(option.target.name), String(index)]));
        entry = plan.eligible[Number.parseInt(target, 10)];
        if (!entry || !valid()) return "0";
    }
    let selection = await buttons(session, "Charger", panel("Carry the Momentum",
        `You moved ${feetLabel(entry.traveled, entry.target.document.parent)} before hitting <strong>${escape(entry.target.name)}</strong>. Choose one benefit for this hit.`),
    [...(plan.damage ? [["Deal 1d8 Extra Damage", "damage"]] : []),
        ...(entry.push ? [["Push the Target", "push"]] : []), ["Cancel", "cancel"]]);
    let stillEligible = available(workflow);
    let targetStillEligible = stillEligible?.eligible.find(option => option.target === entry.target);
    if (!targetStillEligible || (selection !== "damage" && selection !== "push") ||
        (selection === "damage" && !stillEligible.damage) || (selection === "push" && !targetStillEligible.push)) return "0";
    let change = {use: true, movement: plan.last};
    if (selection === "push") {
        let scene = entry.target.document.parent;
        let units = lengthUnit(scene.grid.units);
        let input = await ask(session, {title: "Charger", content: panel("Drive Them Back",
            `Push <strong>${escape(entry.target.name)}</strong> up to ${feetLabel(10, scene)} away. A blocked path shortens the push.`),
        inputs: [["text", [{name: "distance", label: "Push distance (" + units + ")", options: {currentValue: feet(10, units)}}]]],
        buttons: "okCancel"});
        let amount = inFeet(Number(String(input?.distance).replace(",", ".")), units);
        if (!input?.buttons || !(amount > 0 && amount <= 10) ||
            !available(workflow)?.eligible.some(option => option.target === entry.target && option.push)) return "0";
        let document = entry.target.document;
        let to = pushDestination(workflow.token, entry.target, feet(amount, document.parent.grid.units));
        if (!to) {
            ui.notifications.info("Charger could not push the target from its current position.");
            return "0";
        }
        change.push = {uuid: document.uuid, from: {x: document.x, y: document.y, elevation: document.elevation}, feet: amount};
    }
    if (!await changeTurn(plan.combatant, plan.turn, change)) return "0";
    return selection === "damage" ? "1d8" : "0[Charger Push]";
}

function isDash(workflow) {
    return workflow.item?.system?.identifier === "dash" || label(workflow.activity, "dash");
}

async function afterUse(workflow) {
    if (workflow.aborted || !feat(workflow.actor)) return;
    let combatant = workflow.token?.document?.combatant;
    let turn = currentTurn(combatant);
    let dash = isDash(workflow);
    if (dash && dashed.has(workflow)) return;
    if (dash) dashed.add(workflow);
    let activation = workflow.activity?.effectiveActivationType ?? workflow.activity?.activation?.type;
    if (!turn || !(dash || workflow.attackRoll || ["action", "bonus", "reaction"].includes(activation))) return;
    let snapshot = snapshots.get(workflow);
    await changeTurn(combatant, turn, {dash, barrier: snapshot?.last ?? movementId(workflow.token)});
}

function dashStyle(wrapped, waypoint, ...args) {
    let style = wrapped(waypoint, ...args);
    let token = this.token;
    if (!style) return style;
    let shift = shiftRulerBudget(token, waypoint);
    if (shift?.limit !== undefined) return shiftRulerStyle(shift, style);
    let count = stateOf(token?.document?.combatant).dashes;
    if ((!count && !shift) || !(game.user.id in (token._plannedMovement ?? {})) || !waypoint.actionConfig?.visualize ||
        waypoint.actionConfig.teleport) return style;
    let movement = token.actor.system.attributes.movement;
    let speed = movement[waypoint.action] ?? 0;
    if (CONFIG.DND5E.movementTypes[waypoint.action]?.walkFallback || !CONFIG.DND5E.movementTypes[waypoint.action]) {
        speed = Math.max(speed, movement.walk);
    }
    let units = token.document.parent.grid.units;
    speed = feet(inFeet(speed, movement.units), units);
    let bonus = feet(10, units);
    let cost = shift?.cost ?? waypoint.measurement.cost;
    let colors = CONFIG.DND5E.tokenRulerColors;
    if (speed > 0) {
        let limit = speed + (count ?? 0) * (speed + bonus);
        let color = cost <= limit + 0.001 ? colors.normal : !count && cost <= 2 * speed + 0.001 ? colors.double : colors.triple;
        style.color = color ?? style.color;
    }
    return style;
}

async function moveDash({workflow}, original, args) {
    if (!feat(workflow.actor) || !workflow.token) return original(args);
    let token = workflow.token;
    let scene = token.document.parent;
    let movement = workflow.actor.system.attributes.movement;
    let speed = feet(inFeet(movement.walk, movement.units), scene.grid.units);
    let allowance = speed + feet(10, scene.grid.units);
    if (!(speed > 0)) return;
    if (!chrisPremades.utils.itemUtils.getConfig(workflow.item, "playAnimation")) {
        ui.notifications.info(`Improved Dash grants ${format(allowance)} ${lengthUnit(scene.grid.units)} of additional walking movement.`);
        return;
    }
    let combatant = token.document.combatant;
    let turn = currentTurn(combatant);
    let valid = () => !workflow.aborted && (!turn || currentTurn(combatant) === turn);
    let session = promptSession(workflow.actor, valid);
    let end = await ask(session, {title: "Improved Dash", content: panel("Take the Open Lane",
        `Dash up to ${format(allowance)} ${lengthUnit(scene.grid.units)}. You can also close this picker and move with the ruler.`),
    point: {sceneId: scene.id, size: scene.grid.distance, label: "Improved Dash"}});
    if (!end || !valid() || canvas.scene !== scene) return;
    let position = {x: end.x - token.w / 2, y: end.y - token.h / 2};
    let target = canvas.grid.isGridless ? position :
        canvas.grid.getSnappedPoint(position, {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
    let waypoint = {...target, action: "walk", elevation: token.document.elevation};
    let start = {x: token.document.x, y: token.document.y, elevation: token.document.elevation};
    if (token.measureMovementPath([start, waypoint]).cost > allowance + 0.001) {
        ui.notifications.warn("That path exceeds your Improved Dash movement. You can still move with the ruler.");
        return;
    }
    await token.document.move(waypoint);
}

function registerDash() {
    if (dashRegistered) return;
    let api = globalThis.chrisPremades?.utils?.macroUtils;
    let modern = api?.getMacro("dash", "modern");
    if (!modern?.midi?.item?.some(entry => entry.pass === "rollFinished")) return;
    api.registerMacros(["modern", "legacy"].map(rules => {
        let dash = api.getMacro("dash", rules) ?? modern;
        return {...dash, identifier: "dash", rules,
            midi: {...dash.midi, item: dash.midi.item.map(entry => entry.pass === "rollFinished" ?
                {...entry, macro: args => moveDash(args, entry.macro, args)} : entry)}};
    }));
    dashRegistered = true;
}

Hooks.once("cprReady", registerDash);
registerRequest("chargerTurn", (sender, data) => game.user.id === game.users.activeGM?.id && updateTurn(sender, data));
Hooks.once("ready", () => {
    CONFIG.MachinationsCharger = {eligible: workflow => Boolean(available(workflow)), choose: chooseCharge};
    Hooks.on("midi-qol.preAttackRoll", captureAttack);
    Hooks.on("midi-qol.RollComplete", afterUse);
    Hooks.on("midi-qol.preCleanup", workflow => {
        if (isHealingShot(workflow)) return afterUse(workflow);
    });
    registerDash();
    for (let method of ["_getSegmentStyle", "_getGridHighlightStyle"]) {
        if (CONFIG.Token.rulerClass?.prototype[method]) libWrapper.register(moduleId, `CONFIG.Token.rulerClass.prototype.${method}`, dashStyle, "WRAPPER");
    }
});
