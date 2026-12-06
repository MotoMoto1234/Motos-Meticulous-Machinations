import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    candidates,
    center,
    cr,
    destination,
    distance,
    gm,
    gmSession,
    gridUnit,
    live,
    mod,
    queue,
    review,
    save,
    undead,
    ward,
    warn
} from "../../spirit-items.mjs";
import {buttons} from "../../prompts.mjs";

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
        undead(t) &&
        (cr(t) === null || cr(t) <= 5) &&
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
            "Which newly exposed undead are spirits of CR 5 or lower?",
            false
        ));
    if (!ids || !valid()) return;
    for (let t of list) {
        if (!valid()) return;
        if (!eligible(t)) continue;
        let checked = [...ward(template).checked, t.id],
            patch = {["flags." + mod + ".spiritWard.checked"]: checked};
        if (ids.includes(t.id)) {
            let saved = await save(t, "cha", 15);
            if (saved === null || !valid() || !eligible(t)) continue;
            if (!saved) {
                patch["flags." + mod + ".spiritWard.repelled"] = [...ward(template).repelled, t.id];
                let pos = destination(scene, t, originOf(template), true);
                await template.update(patch);
                if (pos) await t.move({...pos, action: "teleport"}, {autoRotate: false});
                else warn("No unoccupied destination at 35 feet was found. The GM can place the repelled spirit.");
                continue;
            }
        }
        await template.update(patch);
    }
}

async function placeWard(p) {
    if (
        (p.follow && !live(p.follow)) ||
        (p.name === "Feed To Other" && distance(p.scene, center(p.follow), center(p.bearer)) > 5)
    )
        return;
    let at = p.follow ? center(p.follow) : p.origin;
    if (!p.follow && distance(p.scene, at, center(p.bearer)) > 5) return;
    let [template] = await p.scene.createEmbeddedDocuments("MeasuredTemplate", [
        {
            t: "circle",
            x: at.x,
            y: at.y,
            distance: dnd5e.utils.convertLength(30, "ft", gridUnit(p.scene)),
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
    if (template)
        await queue(template.uuid, async () => {
            await screen(template, p);
            await screen(template);
        });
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

export {expireWards, placeWard};

export async function reviewWard(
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
) {
    if (name === "Feed To Other") {
        follow = scene.tokens.get(targetId);
        if (!follow?.actor || follow === bearer || distance(scene, origin, center(follow)) > 5) return;
    } else if (name === "Pour on a Square") {
        if (
            !Number.isFinite(point?.x) ||
            !Number.isFinite(point?.y) ||
            distance(scene, origin, {...point, elevation: bearer.elevation}) > 5
        )
            return;
        follow = null;
    }
    origin = follow ? center(follow) : {x: point.x, y: point.y, elevation: bearer.elevation};
    let list = candidates(scene, origin, true);
    offered = list.map((t) => t.id);
    if (!list.length) {
        if (
            (await buttons(
                gmSession(valid),
                item.name,
                source +
                    " is using Spirit Repellent. No eligible undead are in range. Place the ward for new arrivals?",
                [
                    ["Place ward", "place"],
                    ["Cancel", "cancel"]
                ]
            )) !== "place"
        )
            return;
    } else
        ids = await review(
            list,
            valid,
            item.name,
            source +
                " is using Spirit Repellent. Check only undead that count as spirits. For an unlisted CR, approve only if you judge it CR 5 or lower. Confirm an empty selection to place the ward without affecting these creatures.",
            false
        );
    if (!ids) return;

    return {follow, origin, ids, offered, name};
}

async function onSpiritRepellent({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.spirits.prepare(workflow);
}

async function onSpiritRepellentEvent({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.spirits.resolve(workflow);
}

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
