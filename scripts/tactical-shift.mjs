import {buttons, promptSession} from "./prompts.mjs";

const moduleId = "motos-meticulous-machinations";
const cpr = "chris-premades";
const flag = "tacticalShift";
const offered = new WeakSet();
const movements = new Map();
const epsilon = 0.001;
const validColor = 0x59ded3;
const invalidColor = 0xe17b79;

function turnKey(document) {
    const combat = document.combatant?.combat;
    return combat?.started ? `${combat.uuid}:${combat.round}:${combat.turn}` : null;
}

function ledger(document) {
    const turn = turnKey(document);
    const saved = document.flags?.[moduleId]?.[flag];
    return saved?.turn === turn ? saved : {turn, moves: []};
}

function pending(document) {
    const plan = ledger(document).pending;
    return plan?.userId === game.user.id ? plan : undefined;
}

function allowanceFor(document, action) {
    const movement = document.actor?.system.attributes?.movement;
    if (!movement) return 0;
    const config = CONFIG.DND5E.movementTypes[action];
    let speed = movement[action] ?? 0;
    if (config?.walkFallback || !config) speed = Math.max(speed, movement.walk ?? 0);
    if (CONFIG.Token.movement.actions[action]?.teleport) return 0;
    speed = Math.floor(speed / 2);
    const metric = units => /^(m|meter|meters|metre|metres)$/i.test(units ?? "");
    if (metric(movement.units) !== metric(document.parent.grid.units)) {
        speed *= metric(movement.units) ? 1 / 0.3048 : 0.3048;
    }
    return speed;
}

function secondWind(workflow) {
    const {item, activity} = workflow;
    const identifiers = [item?.system?.identifier, item?.flags?.[cpr]?.info?.identifier, item?.name];
    return activity?.type === "heal" && (activity.effectiveActivationType ?? activity.activation?.type) === "bonus" &&
        identifiers.some(id => id?.replaceAll(/[- ]/g, "").toLowerCase() === "secondwind");
}

function announce(document) {
    document.object?.renderFlags.set({refreshRuler: true});
    ui.notifications.info("Tactical Shift is ready. Drag this token with the ruler, or press Escape to cancel.");
}

async function offer(workflow, item) {
    const document = workflow.token?.document;
    if (!document || workflow.aborted || !secondWind(workflow) || offered.has(workflow)) return;
    if (!Object.keys(CONFIG.DND5E.movementTypes).some(action => allowanceFor(document, action) > 0)) return;
    offered.add(workflow);
    const turn = turnKey(document);
    const valid = () => !workflow.aborted && document.parent.tokens.has(document.id) && turnKey(document) === turn &&
        item.actor.items.has(item.id);
    const session = promptSession(workflow.actor, valid);
    const answer = await buttons(session, "Tactical Shift",
        `<section class="mmm-tactical-shift"><h2>Take the Opening</h2>
            <p>Second Wind gives you a chance to reposition. Use the normal token ruler to move up to half your Speed without provoking Opportunity Attacks.</p>
            <p>The ruler highlights your allowance in teal. Press Escape to cancel before you move.</p></section>`,
        [["Arm Tactical Shift", "shift"], ["Stay Here", "stay"]]);
    if (answer !== "shift" || !valid()) return;
    const state = {...ledger(document), pending: {id: foundry.utils.randomID(), userId: session.userId, itemId: item.id}};
    await chrisPremades.utils.genericUtils.setFlag(document, moduleId, flag, state);
}

function credit(document) {
    const state = ledger(document);
    if (!state.turn || !document.movementHistory?.length) return 0;
    const ids = new Set([...state.moves, ...(movements.get(document.uuid)?.moves ?? [])]);
    if (!ids.size) return 0;
    return document.movementHistory.reduce((sum, step) => ids.has(step.movementId) ? sum + (step.cost ?? 0) : sum, 0);
}

export function shiftRulerBudget(token, waypoint) {
    const document = token?.document;
    if (!document?.flags?.[moduleId]?.[flag] || waypoint.stage !== "planned" || waypoint.userId !== game.user.id ||
        !waypoint.actionConfig?.visualize || waypoint.actionConfig.teleport) return;
    const cost = waypoint.measurement.cost;
    const plan = pending(document);
    if (plan) {
        const history = token._plannedMovement?.[game.user.id]?.history ?? [];
        const before = history.reduce((sum, step) => sum + (step.cost ?? 0), 0);
        return {cost: Math.max(0, cost - before), limit: allowanceFor(document, waypoint.action)};
    }
    const spent = credit(document);
    if (spent) return {cost: Math.max(0, cost - spent)};
}

export function shiftRulerStyle(budget, style) {
    style.color = budget.limit > 0 && budget.cost <= budget.limit + epsilon ? validColor : invalidColor;
    return style;
}

function rulerLabel(wrapped, waypoint, ...args) {
    const context = wrapped(waypoint, ...args);
    if (!context) return context;
    const budget = shiftRulerBudget(this.token, waypoint);
    if (!budget) return context;
    const format = value => Number.isFinite(value) ? Number(value.toFixed(2)).toLocaleString(game.i18n.lang) : "∞";
    if (budget.limit !== undefined) {
        context.action = {label: "Tactical Shift"};
        context.cost = {total: `${format(budget.cost)} / ${format(budget.limit)}`, units: canvas.grid.units};
        context.cssClass += " mmm-tactical-shift-ruler";
    } else if (context.cost) context.cost.total = format(budget.cost);
    return context;
}

async function protect(document) {
    if (!game.modules.get("gambits-premades")?.active) return;
    return chrisPremades.utils.effectUtils.createEffect(document.actor, {
        name: "Tactical Shift", img: "icons/skills/trades/academics-investigation-puzzles.webp",
        description: "", transfer: false, duration: {seconds: 12},
        changes: [{key: "flags.gambits-premades.oaImmunity", mode: 5, value: "1", priority: 20}],
        flags: {dae: {showIcon: false, specialDuration: ["turnEnd", "combatEnd"]}}
    }, {animate: false});
}

async function prepareMovement(wrapped, movement, operation) {
    const permitted = await wrapped(movement, operation);
    if (permitted === false || movement.method !== "dragging") return permitted;
    const plan = pending(this);
    const running = movements.get(this.uuid);
    const continuation = running?.moves.length && movement.chain.at(-1) === running.moves.at(-1);
    if (!plan || running?.ending || (running && !continuation)) return running ? false : permitted;
    const route = [...movement.passed.waypoints, ...movement.pending.waypoints];
    const mode = route[0]?.action;
    const allowance = allowanceFor(this, mode);
    const cost = (running?.cost ?? 0) + movement.passed.cost + movement.pending.cost;
    if (!allowance || route.some(point => point.action !== mode) || !Number.isFinite(cost) || cost > allowance + epsilon) {
        ui.notifications.warn("Tactical Shift allows up to half your Speed along one movement mode. Try a shorter route.");
        return false;
    }
    if (!movement.passed.distance) return permitted;
    if (continuation) {
        running.expected = movement.id;
        return permitted;
    }
    const state = {document: this, plan, turn: turnKey(this), moves: [], cost: 0, expected: movement.id};
    movements.set(this.uuid, state);
    try {
        state.protection = await protect(this);
    } catch (error) {
        movements.delete(this.uuid);
        console.warn("Machinations could not prepare Tactical Shift movement", error);
        return false;
    }
    if (pending(this)?.id !== plan.id || state.turn !== turnKey(this)) {
        await finishMovement(this, state);
        return false;
    }
    // A later movement hook can reject the move before Foundry emits moveToken.
    state.rejected = setTimeout(() => {
        if (!state.moves.length) void finishMovement(this, state).catch(reportError);
    }, 5000);
    return permitted;
}

function reportError(error) {
    console.warn("Machinations could not finish Tactical Shift", error);
}

async function finishMovement(document, state) {
    if (state.ending) return;
    state.ending = true;
    clearTimeout(state.rejected);
    try {
        // Native movement and its region events have already been dispatched.
        await document.object?.movementAnimationPromise;
        const current = ledger(document);
        if (current.turn === state.turn && current.pending?.id === state.plan.id) {
            const moves = [...new Set([...current.moves, ...state.moves])];
            await chrisPremades.utils.genericUtils.setFlag(document, moduleId, flag, {
                turn: current.turn, moves, pending: state.moves.length ? null : current.pending
            });
        }
    } finally {
        try {
            if (state.protection && fromUuidSync(state.protection.uuid)) {
                await chrisPremades.utils.genericUtils.remove(state.protection);
            }
        } finally {
            movements.delete(document.uuid);
            document.object?.renderFlags.set({refreshRuler: true});
        }
    }
}

async function animate(document, movement, item) {
    const token = document.object;
    const config = item?.flags?.[cpr]?.config;
    if (!token || !config?.playAnimation || !globalThis.Sequence) return;
    const start = document.getCenterPoint(movement.origin);
    const end = document.getCenterPoint(movement.destination);
    const sequence = new Sequence();
    sequence.effect().copySprite(token).atLocation(start).opacity(0.42).fadeOut(350).duration(460);
    const firstStep = document.getCenterPoint(movement.passed.waypoints[0] ?? movement.destination);
    sequence.effect().copySprite(token).atLocation({x: (start.x + firstStep.x) / 2, y: (start.y + firstStep.y) / 2})
        .opacity(0.24).delay(90).fadeOut(270).duration(370);
    const asset = config.trailAnimation?.trim();
    if (asset && (!asset.startsWith("jb2a.") || globalThis.Sequencer?.Database?.entryExists(asset))) {
        sequence.effect().file(asset).atLocation(start).scaleToObject(1.25);
        sequence.effect().file(asset).atLocation(end).scaleToObject(1.1).delay(160);
    }
    await sequence.play();
}

function afterMovement(document, movement) {
    const state = movements.get(document.uuid);
    if (state?.expected !== movement.id) return;
    clearTimeout(state.rejected);
    state.moves.push(movement.id);
    state.cost += movement.passed.cost;
    const item = document.actor?.items.get(state.plan.itemId);
    void animate(document, movement, item).catch(reportError);
    if (!movement.pending.waypoints.length || movement.constrained) void finishMovement(document, state).catch(reportError);
}

function cancel() {
    for (const token of canvas.tokens?.controlled ?? []) {
        const document = token.document;
        if (!pending(document) || movements.has(document.uuid)) continue;
        void chrisPremades.utils.genericUtils.setFlag(document, moduleId, flag, {...ledger(document), pending: null}).catch(reportError);
    }
    return false;
}

Hooks.once("init", () => game.keybindings.register(moduleId, "cancelTacticalShift", {
    name: "Cancel Tactical Shift", editable: [{key: "Escape"}], onDown: cancel
}));

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api, tacticalShift: {offer}};
    libWrapper.register(moduleId, "CONFIG.Token.documentClass.prototype._preUpdateMovement", prepareMovement, "MIXED");
    libWrapper.register(moduleId, "CONFIG.Token.rulerClass.prototype._getWaypointLabelContext", rulerLabel, "WRAPPER");
    Hooks.on("updateToken", (document, changes) => {
        if (changes.flags?.[moduleId]?.[flag]?.pending && pending(document)) announce(document);
    });
    Hooks.on("moveToken", afterMovement);
    Hooks.on("updateCombat", () => {
        for (const state of movements.values()) {
            if (state.turn !== turnKey(state.document)) void finishMovement(state.document, state).catch(reportError);
        }
    });
    Hooks.on("stopToken", document => {
        const state = movements.get(document.uuid);
        if (state?.moves.includes(document.movement.id)) void finishMovement(document, state).catch(reportError);
    });
});
