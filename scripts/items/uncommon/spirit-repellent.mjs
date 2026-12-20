import {aimInScene, feetLabel} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {ask, buttons} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {currentClientId, registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";

let drink = "saveSpiritRepell";
let feed = "a457c6227fca77b5";
let pour = "fab75bc9ea476c4d";
let plans = new WeakMap();
let approvals = new Map();
let queues = new Map();
let ward = template => template.flags[mod]?.spiritWard;
let gm = () => game.users.activeGM?.isSelf;
let live = t => !!t?.actor && t.parent?.tokens.get(t.id) === t;
let undead = t => t.actor?.system.details.type?.value === "undead";
let cr = t => Number.isFinite(t.actor.system.details.cr) ? t.actor.system.details.cr : null;
let candidate = t => undead(t) && (cr(t) === null || cr(t) <= 5);
let center = t => t.getCenterPoint();
let distance = (scene, a, b) => distanceInFeet(scene.grid.measurePath([a, b]).distance, scene);
let sceneLength = (feet, scene) => feet / distanceInFeet(1, scene);

function inReach({bearer, follow, origin, scene}) {
    if (!live(bearer) || bearer.parent !== scene) return false;
    if (follow && (!live(follow) || follow.parent !== scene)) return false;
    return distance(scene, center(bearer), follow ? center(follow) : origin) <= 5;
}

function current(workflow, plan) {
    if (workflow.aborted || game.users.activeGM?.id !== plan.gmId || workflow.activity.id !== plan.activityId ||
        workflow.token?.document !== plan.bearer || !inReach(plan)) return false;
    return plan.activityId !== feed || (workflow.targets.size === 1 && workflow.targets.first().document === plan.follow);
}

async function prepare(workflow, plan) {
    let {bearer, activityId, gmId} = plan;
    if (!gmId || !bearer) return warn("Spirit Repellent needs a placed bearer and an active GM.");
    let scene = bearer.parent;
    plan.scene = scene;
    if (!(distanceInFeet(1, scene) > 0)) return warn("Set a supported distance unit for this scene.");
    if (activityId === pour) {
        let point = await aimInScene({
            token: workflow.token, maxRange: sceneLength(5, scene),
            crosshairsConfig: {size: 0.2, label: "Pour Spirit Repellent"}
        });
        if (!point || point.cancelled || point.valid === false) return true;
        plan.origin = {x: point.x, y: point.y, elevation: bearer.elevation};
    } else if (activityId === feed) {
        plan.follow = workflow.targets.first()?.document;
        if (workflow.targets.size !== 1 || !plan.follow || plan.follow === bearer)
            return warn("Choose one other creature to drink the repellent.");
    } else if (activityId === drink) plan.follow = bearer;
    else return true;
    if (!current(workflow, plan)) return warn(`Choose a recipient or square within ${feetLabel(5)} of the bearer.`);
    let approval = await requestUser(gmId, "reviewRepellent", {
        itemUuid: workflow.item.uuid, tokenUuid: bearer.uuid, activityId, point: plan.origin, targetId: plan.follow?.id
    });
    if (!approval || !current(workflow, plan)) return warn("The ward was not approved for this placement. No dose was spent.");
    plan.key = approval.key;
    plan.clientId = approval.clientId;
}

function onSpiritRepellent({workflow}) {
    if (workflow.aborted) return true;
    if (plans.has(workflow)) return plans.get(workflow).pending;
    let plan = {bearer: workflow.token?.document, activityId: workflow.activity.id, gmId: game.users.activeGM?.id};
    plans.set(workflow, plan);
    plan.pending = prepare(workflow, plan).catch(error => {
        console.warn("MMM repellent review failed", error);
        return warn("The ward could not be approved. No dose was spent.");
    });
    return plan.pending;
}

Hooks.on("dnd5e.activityConsumption", (activity, {workflow}) => {
    let plan = plans.get(workflow);
    if (!plan || activity.uuid !== workflow.activity.uuid) return;
    if (!plan.key || !current(workflow, plan)) {
        plans.delete(workflow);
        warn("The approved placement or active GM changed. No dose was spent.");
        return false;
    }
});

async function onSpiritRepellentEvent({workflow}) {
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!plan?.key || workflow.aborted) return;
    try {
        if (current(workflow, plan) && await requestUser(plan.gmId, "placeRepellent", plan.key, plan.clientId)) return;
    } catch (error) {
        console.warn("MMM repellent placement failed", error);
    }
    warn("Ward placement could not be confirmed. Have the GM check the ward and spent dose before retrying.");
}

async function review(list, valid, title, content) {
    let result = await ask({userId: game.user.id, valid}, {
        title, content,
        inputs: [["checkbox", list.map(t => ({
            name: t.id,
            label: t.name + " · " + t.id.slice(-4) + " · CR " + (cr(t) ?? "?"),
            options: {isChecked: false}
        })), {displayAsRows: true}]],
        buttons: "okCancel"
    });
    return result?.buttons ? list.filter(t => result[t.id] === true).map(t => t.id) : null;
}

registerRequest("reviewRepellent", async (user, {itemUuid, tokenUuid, activityId, point, targetId}) => {
    if (!gm() || ![drink, feed, pour].includes(activityId)) return;
    let item = await fromUuid(itemUuid, {strict: false});
    let bearer = await fromUuid(tokenUuid, {strict: false});
    if (item?.flags?.[mod]?.spiritItem !== "repellent" || bearer?.documentName !== "Token" || !live(bearer)) return;
    let scene = bearer.parent;
    let follow = bearer;
    if (activityId === feed) {
        follow = scene.tokens.get(targetId);
        if (!live(follow) || follow === bearer) return;
    } else if (activityId === pour) {
        if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return;
        follow = null;
    }
    let origin = follow ? center(follow) : {x: point.x, y: point.y, elevation: bearer.elevation};
    let plan = {bearer, scene, origin, follow, userId: user.id};
    let valid = () => gm() && user.active && inReach(plan) && bearer.actor.testUserPermission(user, "OWNER") &&
        bearer.actor.items.get(item.id) === item && item.system.activities.has(activityId);
    if (!valid()) return;
    let list = scene.tokens.filter(t => candidate(t) && distance(scene, origin, center(t)) <= 30);
    let source = foundry.utils.escapeHTML(bearer.name);
    plan.offered = list.map(t => t.id);
    if (!list.length) {
        let choice = await buttons({userId: game.user.id, valid}, item.name,
            source + " is using Spirit Repellent. No eligible undead are in range. Place the ward for new arrivals?",
            [["Place ward", "place"], ["Cancel", "cancel"]]);
        if (choice !== "place") return;
        plan.ids = [];
    } else {
        plan.ids = await review(list, valid, item.name, source +
            " is using Spirit Repellent. Check only undead that count as spirits. For an unlisted CR, approve only if you judge it CR 5 or lower. Confirm an empty selection to place the ward without affecting these creatures.");
    }
    if (!plan.ids || !valid()) return;
    let key = foundry.utils.randomID();
    plan.timer = setTimeout(() => approvals.delete(key), 600000);
    approvals.set(key, plan);
    return {key, clientId: currentClientId()};
});

registerRequest("placeRepellent", async (user, key) => {
    let plan = approvals.get(key);
    if (!plan || plan.userId !== user.id) return false;
    approvals.delete(key);
    clearTimeout(plan.timer);
    if (!gm() || !user.active || !inReach(plan) || !plan.bearer.actor.testUserPermission(user, "OWNER")) return false;
    return placeWard(plan);
});

function queue(key, fn) {
    let job = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    queues.set(key, job);
    return job.finally(() => {
        if (queues.get(key) === job) queues.delete(key);
    });
}

async function save(t) {
    let [roll] =
        (await t.actor.rollSavingThrow(
            {ability: "cha", rolls: [{options: {target: 15}}]},
            {configure: false},
            t.hidden ? {rollMode: "gmroll"} : {}
        )) ?? [];
    return Number.isFinite(roll?.total) ? roll.total >= 15 : null;
}

function open(scene, t, x, y, z) {
    let {sizeX, sizeY} = scene.grid,
        w = t.width * sizeX,
        h = t.height * sizeY,
        b = scene.dimensions;
    if (x < b.sceneX || y < b.sceneY || x + w > b.sceneX + b.sceneWidth || y + h > b.sceneY + b.sceneHeight)
        return false;
    return !scene.tokens.some(
        (o) =>
            o !== t &&
            o.elevation === z &&
            x < o.x + o.width * sizeX &&
            x + w > o.x &&
            y < o.y + o.height * sizeY &&
            y + h > o.y
    );
}

function destination(scene, t, origin) {
    let g = scene.grid,
        z = origin.elevation ?? 0;
    let positions = [];
    let consider = (p) => {
        let x = Math.round(p.x - (t.width * g.sizeX) / 2),
            y = Math.round(p.y - (t.height * g.sizeY) / 2);
        let d = distance(scene, origin, {...p, elevation: z});
        if (Math.abs(d - 35) > 0.01 || !open(scene, t, x, y, z)) return;
        positions.push({x, y, elevation: z});
    };
    let px = sceneLength(35, scene) * g.size / g.distance;
    if (g.isGridless) {
        for (let i = 0; i < 72; i++) {
            let a = (i * Math.PI) / 36;
            consider({x: origin.x + px * Math.cos(a), y: origin.y + px * Math.sin(a)});
        }
    } else {
        let box = {x: origin.x - px * 2, y: origin.y - px * 2, width: px * 4, height: px * 4};
        let [i0, j0, i1, j1] = g.getOffsetRange(box);
        for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) consider(g.getCenterPoint({i, j}));
    }
    return positions.length ? positions[Math.floor(CONFIG.Dice.randomUniform() * positions.length)] : null;
}

function originOf(template) {
    let s = ward(template);
    if (s.follow) {
        let t = template.parent.tokens.get(s.follow);
        return t ? center(t) : null;
    }
    return {x: template.x, y: template.y, elevation: s.elevation};
}

function traveled(t, move, waypoints) {
    let previous = t.getCenterPoint(move.origin),
        points = [];
    for (let step of waypoints) {
        let next = t.getCenterPoint(step);
        let jump = CONFIG.Token.movement.actions[step.action]?.teleport;
        let count = jump
            ? 1
            : Math.max(
                  1,
                  Math.ceil(Math.hypot(next.x - previous.x, next.y - previous.y) / (t.parent.grid.size / 4))
              );
        for (let i = 1; i <= count; i++) {
            let f = i / count;
            points.push({
                x: previous.x + (next.x - previous.x) * f,
                y: previous.y + (next.y - previous.y) * f,
                elevation: previous.elevation + (next.elevation - previous.elevation) * f,
                forced: step.action === "displace"
            });
        }
        previous = next;
    }
    return points;
}

async function screen(template, initial, crossed = []) {
    let scene = template.parent,
        s = ward(template),
        origin = originOf(template);
    let valid = () =>
        gm() && scene.templates.has(template.id) && game.time.worldTime < s.until && !!originOf(template);
    if (!origin || !valid()) return;
    let eligible = (t) =>
        live(t) &&
        candidate(t) &&
        (crossed.includes(t) || distance(scene, originOf(template), center(t)) <= 30);
    let list = scene.tokens.filter((t) => !s.checked.includes(t.id) && eligible(t));
    if (initial) list = list.filter((t) => initial.offered.includes(t.id));
    if (!list.length) return;
    let ids =
        initial?.ids ??
        (await review(
            list,
            valid,
            "Spirit Repellent",
            "Which newly exposed undead are spirits of CR 5 or lower?"
        ));
    if (!ids || !valid()) return;
    for (let t of list) {
        if (!valid()) return;
        if (!eligible(t)) continue;
        let checked = [...ward(template).checked, t.id],
            patch = {["flags." + mod + ".spiritWard.checked"]: checked};
        if (ids.includes(t.id)) {
            let saved = await save(t);
            if (saved === null || !valid() || !eligible(t)) continue;
            if (!saved) {
                patch["flags." + mod + ".spiritWard.repelled"] = [...ward(template).repelled, t.id];
                let pos = destination(scene, t, originOf(template));
                await template.update(patch);
                if (pos) await t.move({...pos, action: "teleport"}, {autoRotate: false});
                else warn(`No unoccupied destination at ${feetLabel(35)} was found. The GM can place the repelled spirit.`);
                continue;
            }
        }
        await template.update(patch);
    }
}

async function placeWard(p) {
    let at = p.follow ? center(p.follow) : p.origin;
    let [template] = await p.scene.createEmbeddedDocuments("MeasuredTemplate", [
        {
            t: "circle",
            x: at.x,
            y: at.y,
            distance: sceneLength(30, p.scene),
            fillColor: "#6ba99b",
            user: game.user.id,
            flags: {
                [mod]: {
                    spiritWard: {
                        follow: p.follow?.id ?? null,
                        elevation: at.elevation,
                        until: game.time.worldTime + 60,
                        checked: [],
                        repelled: []
                    }
                }
            }
        }
    ]);
    if (!template) return false;
    await queue(template.uuid, async () => {
        await screen(template, p);
        await screen(template);
    });
    return true;
}

Hooks.on("moveToken", async (t, move) => {
    if (!gm()) return;
    for (let template of t.parent.templates) {
        let s = ward(template);
        if (!s || s.until <= game.time.worldTime) continue;
        if (t.id !== s.follow && (!undead(t) || s.checked.includes(t.id))) continue;
        let path = traveled(t, move, move.passed.waypoints),
            origin = originOf(template);
        if (!origin) continue;
        let crossed =
            t.id === s.follow
                ? t.parent.tokens.filter(
                      (other) =>
                          undead(other) &&
                          !s.checked.includes(other.id) &&
                          path.some((at) => distance(t.parent, at, center(other)) <= 30)
                  )
                : path.some((at) => distance(t.parent, at, origin) <= 30)
                  ? [t]
                  : [];
        await queue(template.uuid, async () => {
            if (!t.parent.templates.has(template.id)) return;
            if (t.id === s.follow) {
                let {x, y} = center(t);
                await template.update({x, y});
            }
            await screen(template, null, crossed);
        });
    }
});

Hooks.on("preMoveToken", (t, move) => {
    for (let template of t.parent.templates) {
        let s = ward(template),
            origin = s && originOf(template);
        if (!origin || s.until <= game.time.worldTime || !s.repelled.includes(t.id) || s.follow === t.id) continue;
        let prior = distance(t.parent, origin, t.getCenterPoint(move.origin));
        let path = traveled(t, move, move.pending.waypoints);
        for (let at of path) {
            let d = distance(t.parent, origin, at);
            if (!at.forced && d <= 30 && (d < prior || at === path.at(-1))) {
                ui.notifications.warn(
                    "Spirit Repellent prevents willing entry. Use forced displacement for involuntary movement."
                );
                return false;
            }
            prior = d;
        }
    }
});

Hooks.on("createToken", async (t) => {
    if (gm() && undead(t))
        for (let template of t.parent.templates.filter((t) => ward(t)))
            await queue(template.uuid, () => screen(template));
});

Hooks.on("deleteToken", async (t) => {
    if (gm())
        for (let template of t.parent.templates.filter((x) => ward(x)?.follow === t.id)) await template.delete();
});

async function expireWards(time) {
    if (gm())
        for (let scene of game.scenes)
            for (let t of scene.templates.filter((t) => ward(t)?.until <= time)) await t.delete();
}

Hooks.on("updateWorldTime", expireWards);

Hooks.once("ready", () => expireWards(game.time.worldTime));

registerItemMacros({
    identifier: "mmmUncommonSpiritRepellent",
    name: "Spirit Repellent",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onSpiritRepellent},
            {pass: "rollFinished", priority: 50, macro: onSpiritRepellentEvent}
        ]
    }
});
