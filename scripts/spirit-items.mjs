import {reviewUrn} from "./items/uncommon/roakes-clay-urn.mjs";

import {reviewWard} from "./items/uncommon/spirit-repellent.mjs";

import {ask, buttons} from "./prompts.mjs";
import {expireWards, placeWard} from "./items/uncommon/spirit-repellent.mjs";
import {useUrn} from "./items/uncommon/roakes-clay-urn.mjs";

let mod = "motos-meticulous-machinations",
    socket;

let plans = new WeakMap(),
    tickets = new Map(),
    queues = new Map();

let flags = (d) => d?.flags?.[mod] ?? {};

let ward = (t) => flags(t).spiritWard;

let gm = () => game.users.activeGM?.isSelf;

let warn = (s) => {
    ui.notifications.warn(s);
    return true;
};

let label = (t) => foundry.utils.escapeHTML(t.name) + " · " + t.id.slice(-4);

let gmSession = (valid) => ({userId: game.users.activeGM.id, valid});

let live = (d) => Boolean(d && d.parent?.tokens.get(d.id) === d);

let cr = (t) => (Number.isFinite(t?.actor?.system.details.cr) ? t.actor.system.details.cr : null);

let undead = (t) => t.actor?.system.details.type?.value === "undead";

let center = (t) => t.getCenterPoint();

function gridUnit(scene) {
    let unit = String(scene.grid.units || "ft")
        .trim()
        .toLowerCase()
        .replace(/\.$/, "");
    return {feet: "ft", foot: "ft", meters: "m", metres: "m"}[unit] ?? unit;
}

function distance(scene, a, b) {
    return dnd5e.utils.convertLength(scene.grid.measurePath([a, b]).distance, gridUnit(scene), "ft");
}

function candidates(scene, origin, repellent) {
    return scene.tokens.filter(
        (t) =>
            undead(t) && distance(scene, origin, center(t)) <= 30 && (!repellent || cr(t) === null || cr(t) <= 5)
    );
}

function queue(key, fn) {
    let job = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    queues.set(key, job);
    return job.finally(() => {
        if (queues.get(key) === job) queues.delete(key);
    });
}

function asGM(name, fn, data) {
    return gm() ? fn(data) : socket.executeAsUser(name, game.users.activeGM.id, data);
}

async function review(list, valid, title, content, single) {
    if (single) {
        let id = await buttons(gmSession(valid), title, content, [
            ...list.map((t) => [label(t) + " · CR " + (cr(t) ?? "?"), t.id]),
            ["Approve none", "none"]
        ]);
        return list.filter((t) => t.id === id).map((t) => t.id);
    }
    if (!list.length) return [];
    let result = await ask(gmSession(valid), {
        title,
        content,
        inputs: [
            [
                "checkbox",
                list.map((t) => ({
                    name: t.id,
                    label: label(t) + " · CR " + (cr(t) ?? "?"),
                    options: {isChecked: false}
                })),
                {displayAsRows: true}
            ]
        ],
        buttons: "okCancel"
    });
    return result?.buttons ? list.filter((t) => result[t.id] === true).map((t) => t.id) : null;
}

async function prepareGM({itemUuid, tokenUuid, name, point, targetId}) {
    if (!gm()) return;
    let item = await fromUuid(itemUuid),
        bearer = await fromUuid(tokenUuid),
        kind = flags(item).spiritItem;
    if (
        !kind ||
        !live(bearer) ||
        item.actor?.uuid !== bearer.actor?.uuid ||
        !item.system.activities.some((a) => a.name === name)
    )
        return;
    let scene = bearer.parent,
        origin = center(bearer),
        follow = bearer,
        ids = [],
        offered = [];
    let valid = () => gm() && live(bearer) && bearer.actor?.items.get(item.id) === item;
    let source = foundry.utils.escapeHTML(bearer.name);
    let result =
        kind === "urn"
            ? await reviewUrn(item, scene, origin, follow, ids, offered, name, targetId, valid, source)
            : await reviewWard(
                  item,
                  bearer,
                  scene,
                  origin,
                  follow,
                  ids,
                  offered,
                  name,
                  targetId,
                  point,
                  valid,
                  source
              );
    if (!result) return;
    ({follow, origin, ids, offered, name} = result);
    if (!valid()) return;
    let key = foundry.utils.randomID();
    tickets.set(key, {kind, item, bearer, scene, follow, origin, offered, ids, name});
    setTimeout(() => tickets.delete(key), 10 * 60 * 1000);
    return key;
}

async function prepare(w) {
    let token = w.token?.document;
    if (!game.users.activeGM || !token || (!gm() && !socket))
        return warn("This item needs a placed bearer and an active GM for spirit approval.");
    let name = w.activity.name,
        point,
        targetId;
    if (name === "Pour on a Square") {
        point = await chrisPremades.utils.crosshairUtils.aimCrosshair({
            token: w.token,
            maxRange: dnd5e.utils.convertLength(5, "ft", gridUnit(token.parent)),
            crosshairsConfig: {size: 0.2, label: "Pour Spirit Repellent"}
        });
        if (!point || point.cancelled || point.valid === false) return true;
        point = {x: point.x, y: point.y};
    } else if (name === "Feed To Other") {
        if (w.targets.size !== 1) return warn("Choose one other creature to drink the repellent.");
        targetId = w.targets.first().id;
    } else if (name === "Present Urn" && game.user.targets.size === 1) targetId = game.user.targets.first().id;
    let key = await asGM("reviewSpiritItem", prepareGM, {
        itemUuid: w.item.uuid,
        tokenUuid: token.uuid,
        name,
        point,
        targetId
    });
    if (!key) return warn("The use did not proceed. No charge was spent.");
    plans.set(w, {key, targetId});
}

async function resolve(w) {
    let p = plans.get(w);
    plans.delete(w);
    if (!p || w.aborted || !game.users.activeGM) return;
    if (w.activity.name === "Feed To Other" && (w.targets.size !== 1 || w.targets.first()?.id !== p.targetId))
        return;
    await asGM("resolveSpiritItem", commitGM, p.key);
}

async function save(t, ability, dc) {
    let [roll] =
        (await t.actor.rollSavingThrow(
            {ability, rolls: [{options: {target: dc}}]},
            {configure: false},
            t.hidden ? {rollMode: "gmroll"} : {}
        )) ?? [];
    return Number.isFinite(roll?.total) ? roll.total >= dc : null;
}

function open(scene, t, x, y, z, ignore) {
    let {sizeX, sizeY} = scene.grid,
        w = t.width * sizeX,
        h = t.height * sizeY,
        b = scene.dimensions;
    if (x < b.sceneX || y < b.sceneY || x + w > b.sceneX + b.sceneWidth || y + h > b.sceneY + b.sceneHeight)
        return false;
    return !scene.tokens.some(
        (o) =>
            o !== ignore &&
            o.elevation === z &&
            x < o.x + o.width * sizeX &&
            x + w > o.x &&
            y < o.y + o.height * sizeY &&
            y + h > o.y
    );
}

function destination(scene, t, origin, repel) {
    let g = scene.grid,
        b = scene.dimensions,
        z = origin.elevation ?? 0;
    let positions = [],
        nearest = Infinity;
    let consider = (p) => {
        let x = Math.round(p.x - (t.width * g.sizeX) / 2),
            y = Math.round(p.y - (t.height * g.sizeY) / 2);
        let d = distance(scene, origin, {...p, elevation: z});
        if (repel ? Math.abs(d - 35) > 0.01 : d > nearest + 0.001) return;
        if (!open(scene, t, x, y, z, repel ? t : null)) return;
        if (!repel && d < nearest - 0.001) {
            nearest = d;
            positions = [];
        }
        positions.push({x, y, elevation: z});
    };
    let px = (dnd5e.utils.convertLength(35, "ft", gridUnit(scene)) * g.size) / g.distance;
    if (g.isGridless) {
        let step = Math.max(g.size / 2, (t.width * g.sizeX) / 2);
        let limit = repel ? px : Math.hypot(b.sceneWidth, b.sceneHeight);
        for (let r = repel ? px : 0; r <= limit; r += step) {
            for (let i = 0; i < 72; i++) {
                let a = (i * Math.PI) / 36;
                consider({x: origin.x + r * Math.cos(a), y: origin.y + r * Math.sin(a)});
            }
            if (positions.length || repel) break;
        }
    } else {
        let box = repel
            ? {x: origin.x - px * 2, y: origin.y - px * 2, width: px * 4, height: px * 4}
            : {x: b.sceneX, y: b.sceneY, width: b.sceneWidth, height: b.sceneHeight};
        let [i0, j0, i1, j1] = g.getOffsetRange(box);
        for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) consider(g.getCenterPoint({i, j}));
    }
    return positions.length ? positions[Math.floor(CONFIG.Dice.randomUniform() * positions.length)] : null;
}

async function commitGM(key) {
    if (!gm()) return;
    let p = tickets.get(key);
    tickets.delete(key);
    if (!p || !live(p.bearer)) return;
    if (p.kind === "urn") return queue(p.item.uuid, () => useUrn(p));
    return placeWard(p);
}

Hooks.once("socketlib.ready", () => {
    socket = socketlib.registerModule(mod);
    socket.register("reviewSpiritItem", prepareGM);
    socket.register("resolveSpiritItem", commitGM);
});

Hooks.once("ready", () => {
    let module = game.modules.get(mod);
    module.api = {...module.api, spirits: {prepare, resolve}};
    return expireWards(game.time.worldTime);
});

export {
    candidates,
    center,
    cr,
    destination,
    distance,
    flags,
    gm,
    gridUnit,
    label,
    live,
    mod,
    queue,
    review,
    save,
    undead,
    ward,
    warn
};

export {gmSession};
