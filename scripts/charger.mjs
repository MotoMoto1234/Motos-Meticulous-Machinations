import {ask, buttons, promptSession} from "./prompts.mjs";
import {registerRequest, requestUser} from "./user-requests.mjs";
import {confirmGMAction, ownsActor} from "./spend-permissions.mjs";
import {chargeDistance, pushDestination} from "./charger-movement.mjs";
import {isHealingShot} from "./items/uncommon/shared/healing-arrow.mjs";
import {shiftRulerBudget, shiftRulerStyle} from "./tactical-shift.mjs";

const moduleId = "motos-meticulous-machinations";
const cpr = "chris-premades";
const snapshots = new WeakMap();
const queues = new Map();
const dashed = new WeakSet();
let dashRegistered = false;

const feat = actor => actor?.items.find(item => item.flags?.[moduleId]?.charger);
const escape = value => foundry.utils.escapeHTML(String(value));
const label = (activity, key) => !!activity && activity.item?.flags?.[cpr]?.activityIdentifiers?.[key] === activity.id;
const historyOf = token => token?.document?.movementHistory ?? [];
const movementId = token => historyOf(token).at(-1)?.movementId;
const format = distance => Number(distance.toFixed(1));

function currentTurn(combatant) {
    const combat = combatant?.parent;
    return combat?.started && combat.combatant?.id === combatant.id ? `${combat.uuid}:${combat.round}:${combat.turn}` : undefined;
}

function stateOf(combatant, turn = currentTurn(combatant)) {
    const saved = combatant?.flags?.[moduleId]?.charger;
    return turn && saved?.turn === turn ? saved : {turn};
}

function feet(distance, units) {
    return ["m", "meter", "meters"].includes(String(units).toLowerCase()) ? distance * 0.3048 : distance;
}

function inFeet(distance, units) {
    return distance / feet(1, units);
}

function isAttackAction(workflow) {
    const {item, activity} = workflow;
    if (!activity?.attack || activity.actionType !== "mwak" || workflow.AoO ||
        workflow.attackMode?.startsWith("thrown") || item?.type === "spell" ||
        (activity.effectiveActivationType ?? activity.activation?.type) !== "action") return false;
    const trigger = workflow.workflowOptions?.triggeringActivityUuid;
    return !trigger || fromUuidSync(trigger)?.item?.type !== "spell";
}

function captureAttack(workflow) {
    snapshots.delete(workflow);
    if (!isAttackAction(workflow) || !feat(workflow.actor)) return;
    const token = workflow.token;
    const combatant = token?.document?.combatant;
    const turn = currentTurn(combatant);
    const history = historyOf(token);
    if (!turn || history.length < 2) return;
    snapshots.set(workflow, {combatant, turn, history: [...history], last: history.at(-1).movementId,
        barrier: stateOf(combatant, turn).barrier});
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
    const plan = workflow && snapshots.get(workflow);
    if (!plan || workflow.aborted || workflow.isFumble || !isAttackAction(workflow) || isHealingShot(workflow) ||
        currentTurn(plan.combatant) !== plan.turn || stateOf(plan.combatant).used || movementId(workflow.token) !== plan.last) return;
    const item = feat(workflow.actor);
    const token = workflow.token;
    if (!item || !token) return;
    const grid = token.document.parent.grid;
    const {actorUtils} = chrisPremades.utils;
    const size = actorUtils.getSize(workflow.actor);
    const hits = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
    const eligible = [];
    for (const target of hits) {
        if (!target.actor || target === token || target.document.parent !== token.document.parent) continue;
        const traveled = traveledToward(token, target, plan.history, plan.barrier, item);
        if (traveled + 0.001 < feet(10, grid.units)) continue;
        const targetSize = actorUtils.getSize(target.actor);
        const push = Number.isInteger(size) && Number.isInteger(targetSize) && targetSize <= size + 1;
        if (hits.size === 1 || push) eligible.push({target, traveled: inFeet(traveled, grid.units), push});
    }
    return eligible.length ? {...plan, damage: hits.size === 1, eligible} : undefined;
}

async function updateTurn(sender, {combatantUuid, turn, change}) {
    const previous = queues.get(combatantUuid) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(async () => {
        const combatant = await fromUuid(combatantUuid);
        if (!combatant || !ownsActor(sender, combatant.actor) || !turn || currentTurn(combatant) !== turn || !feat(combatant.actor)) return false;
        const state = stateOf(combatant, turn);
        if (change.use) {
            if (state.used || combatant.token.movementHistory.at(-1)?.movementId !== change.movement) return false;
            if (change.push) {
                const target = await fromUuid(change.push.uuid);
                const {actorUtils} = chrisPremades.utils;
                const targetSize = target?.actor && actorUtils.getSize(target.actor);
                const sourceSize = actorUtils.getSize(combatant.actor);
                let amount = change.push.feet;
                if (!Number.isFinite(amount) || amount <= 0 || amount > 10 || !target?.object || !combatant.token.object ||
                    !Number.isInteger(targetSize) || !Number.isInteger(sourceSize) ||
                    target.parent !== combatant.token.parent || target.uuid === combatant.token.uuid ||
                    target.x !== change.push.from.x || target.y !== change.push.from.y || target.elevation !== change.push.from.elevation ||
                    targetSize > sourceSize + 1) return false;
                if (!ownsActor(sender, target.actor)) {
                    let accepted = await confirmGMAction(sender, combatant.actor, `Push ${target.name} up to ${amount} feet with Charger`);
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
                    const moved = await target.move({...to, action: "displace"}, {constrainOptions: {ignoreCost: true}});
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
        const updated = {...state, barrier: change.barrier ?? null};
        if (change.dash) updated.dashes = (state.dashes ?? 0) + 1;
        await combatant.setFlag(moduleId, "charger", updated);
        return true;
    });
    queues.set(combatantUuid, next);
    try {return await next;}
    finally {if (queues.get(combatantUuid) === next) queues.delete(combatantUuid);}
}

async function changeTurn(combatant, turn, change) {
    const gm = game.users.activeGM;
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
    const plan = available(workflow);
    if (!plan) return "0";
    const valid = () => Boolean(available(workflow));
    const session = promptSession(workflow.actor, valid);
    let entry = plan.eligible[0];
    if (plan.eligible.length > 1) {
        const target = await buttons(session, "Charger", panel("Choose the Creature", "Select a creature hit by the charge."),
            plan.eligible.map((option, index) => [escape(option.target.name), String(index)]));
        entry = plan.eligible[Number.parseInt(target, 10)];
        if (!entry || !valid()) return "0";
    }
    const selection = await buttons(session, "Charger", panel("Carry the Momentum",
        `You moved ${format(entry.traveled)} feet before hitting <strong>${escape(entry.target.name)}</strong>. Choose one benefit for this hit.`),
    [...(plan.damage ? [["Deal 1d8 Extra Damage", "damage"]] : []),
        ...(entry.push ? [["Push the Target", "push"]] : []), ["Cancel", "cancel"]]);
    const stillEligible = available(workflow);
    const targetStillEligible = stillEligible?.eligible.find(option => option.target === entry.target);
    if (!targetStillEligible || (selection !== "damage" && selection !== "push") ||
        (selection === "damage" && !stillEligible.damage) || (selection === "push" && !targetStillEligible.push)) return "0";
    const change = {use: true, movement: plan.last};
    if (selection === "push") {
        const input = await ask(session, {title: "Charger", content: panel("Drive Them Back",
            `Push <strong>${escape(entry.target.name)}</strong> up to 10 feet away. A blocked path shortens the push.`),
        inputs: [["number", [{name: "feet", label: "Push distance in feet", options: {currentValue: 10, min: 1, max: 10, step: 1}}]]],
        buttons: "okCancel"});
        const amount = Number(input?.feet);
        if (!input?.buttons || !(amount > 0 && amount <= 10) ||
            !available(workflow)?.eligible.some(option => option.target === entry.target && option.push)) return "0";
        const document = entry.target.document;
        const to = pushDestination(workflow.token, entry.target, feet(amount, document.parent.grid.units));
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
    const combatant = workflow.token?.document?.combatant;
    const turn = currentTurn(combatant);
    const dash = isDash(workflow);
    if (dash && dashed.has(workflow)) return;
    if (dash) dashed.add(workflow);
    const activation = workflow.activity?.effectiveActivationType ?? workflow.activity?.activation?.type;
    if (!turn || !(dash || workflow.attackRoll || ["action", "bonus", "reaction"].includes(activation))) return;
    const snapshot = snapshots.get(workflow);
    await changeTurn(combatant, turn, {dash, barrier: snapshot?.last ?? movementId(workflow.token)});
}

function dashStyle(wrapped, waypoint, ...args) {
    const style = wrapped(waypoint, ...args);
    const token = this.token;
    if (!style) return style;
    const shift = shiftRulerBudget(token, waypoint);
    if (shift?.limit !== undefined) return shiftRulerStyle(shift, style);
    const count = stateOf(token?.document?.combatant).dashes;
    if ((!count && !shift) || !(game.user.id in (token._plannedMovement ?? {})) || !waypoint.actionConfig?.visualize ||
        waypoint.actionConfig.teleport) return style;
    const movement = token.actor.system.attributes.movement;
    let speed = movement[waypoint.action] ?? 0;
    if (CONFIG.DND5E.movementTypes[waypoint.action]?.walkFallback || !CONFIG.DND5E.movementTypes[waypoint.action]) {
        speed = Math.max(speed, movement.walk);
    }
    const units = token.document.parent.grid.units;
    speed = feet(inFeet(speed, movement.units), units);
    const bonus = feet(10, units);
    const cost = shift?.cost ?? waypoint.measurement.cost;
    const colors = CONFIG.DND5E.tokenRulerColors;
    if (speed > 0) {
        const limit = speed + (count ?? 0) * (speed + bonus);
        const color = cost <= limit + 0.001 ? colors.normal : !count && cost <= 2 * speed + 0.001 ? colors.double : colors.triple;
        style.color = color ?? style.color;
    }
    return style;
}

async function moveDash({workflow}, original, args) {
    if (!feat(workflow.actor) || !workflow.token) return original(args);
    // The ruler already includes this Dash. The optional destination picker uses native movement, so the path counts for Charger.
    const token = workflow.token;
    const scene = token.document.parent;
    const movement = workflow.actor.system.attributes.movement;
    const speed = feet(inFeet(movement.walk, movement.units), scene.grid.units);
    const allowance = speed + feet(10, scene.grid.units);
    if (!(speed > 0)) return;
    if (!chrisPremades.utils.itemUtils.getConfig(workflow.item, "playAnimation")) {
        ui.notifications.info(`Improved Dash grants ${format(inFeet(allowance, scene.grid.units))} feet of additional walking movement.`);
        return;
    }
    const combatant = token.document.combatant;
    const turn = currentTurn(combatant);
    const valid = () => !workflow.aborted && (!turn || currentTurn(combatant) === turn);
    const session = promptSession(workflow.actor, valid);
    const end = await ask(session, {title: "Improved Dash", content: panel("Take the Open Lane",
        `Dash up to ${format(inFeet(allowance, scene.grid.units))} feet. You can also close this picker and move with the ruler.`),
    point: {sceneId: scene.id, size: scene.grid.distance, label: "Improved Dash"}});
    if (!end || !valid() || canvas.scene !== scene) return;
    const position = {x: end.x - token.w / 2, y: end.y - token.h / 2};
    const target = canvas.grid.isGridless ? position :
        canvas.grid.getSnappedPoint(position, {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
    const waypoint = {...target, action: "walk", elevation: token.document.elevation};
    const start = {x: token.document.x, y: token.document.y, elevation: token.document.elevation};
    if (token.measureMovementPath([start, waypoint]).cost > allowance + 0.001) {
        ui.notifications.warn("That path exceeds your Improved Dash movement. You can still move with the ruler.");
        return;
    }
    await token.document.move(waypoint);
}

function registerDash() {
    if (dashRegistered) return;
    const api = globalThis.chrisPremades?.utils?.macroUtils;
    const modern = api?.getMacro("dash", "modern");
    if (!modern?.midi?.item?.some(entry => entry.pass === "rollFinished")) return;
    api.registerMacros(["modern", "legacy"].map(rules => {
        const dash = api.getMacro("dash", rules) ?? modern;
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
    for (const method of ["_getSegmentStyle", "_getGridHighlightStyle"]) {
        if (CONFIG.Token.rulerClass?.prototype[method]) libWrapper.register(moduleId, `CONFIG.Token.rulerClass.prototype.${method}`, dashStyle, "WRAPPER");
    }
});
