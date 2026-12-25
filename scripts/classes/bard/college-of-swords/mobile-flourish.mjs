import {ask} from "../../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {convertDistance, feetLabel, lengthUnit, pushInScene, sceneFeet, withinFeet} from "../../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {pushDestination} from "../../../feats/charger.mjs?mmm=4f20b322f76d35425579";

function followDestination(bard, target, point, speed) {
    let {document, w, h} = bard;
    let {grid, dimensions} = canvas;
    let position = {x: point.x - w / 2, y: point.y - h / 2};
    let {x, y} = grid.isGridless ? position : document.getSnappedPosition(position);
    let elevation = document.elevation;
    let end = {x, y, elevation, action: "walk"};
    let center = document.getCenterPoint(end);
    if (!dimensions.sceneRect.contains(x, y) || !dimensions.sceneRect.contains(x + w - 1, y + h - 1) ||
        bard.checkCollision(center, {origin: bard.center, type: "move", mode: "any"})) return;
    let path = bard.measureMovementPath([{x: document.x, y: document.y, elevation, action: "walk"}, end], {preview: true});
    if (!(path.distance > 0 && path.distance <= speed && path.cost <= speed)) return;
    let occupied = canvas.tokens.placeables.some(other => other !== bard && other.document.elevation === elevation &&
        x < other.document.x + other.w && x + w > other.document.x &&
        y < other.document.y + other.h && y + h > other.document.y);
    if (occupied) return;
    let size = grid.size;
    let dx = Math.max(0, Math.abs(target.center.x - center.x) - Math.max(0, (target.w + w) / 2 - size));
    let dy = Math.max(0, Math.abs(target.center.y - center.y) - Math.max(0, (target.h + h) / 2 - size));
    let gap = grid.measurePath([{x: center.x, y: center.y, elevation},
        {x: center.x + dx, y: center.y + dy, elevation: target.document.elevation}]).distance;
    if (withinFeet(gap, 5, document.parent)) return end;
}

function walkSpeed(bard) {
    let movement = bard.actor.system.attributes.movement;
    return convertDistance(movement.walk, movement.units, bard.document.parent.grid.units);
}

export async function mobileFlourish(session, bard, target, total, img) {
    let scene = bard.document.parent;
    let units = lengthUnit(scene.grid.units);
    let maximum = sceneFeet(scene, 5 + total);
    let title = "Mobile Flourish";
    let reaction = stage => ({feature: "bladeFlourish", stage, img});
    let answer = await ask(session, {title, reaction: reaction("push"),
        content: "<p>Push <strong>" + foundry.utils.escapeHTML(target.name) + "</strong> up to " +
            feetLabel(5 + total, scene) + ". A blocked path shortens the push. Cancel to skip the push.</p>",
        inputs: [["text", [{name: "distance", label: "Push distance (" + units + ")",
            options: {currentValue: Number(maximum.toFixed(3))}}]]], buttons: "okCancel"});
    if (!session.valid()) return;
    let amount = Number(String(answer?.distance).replace(",", "."));
    if (answer?.buttons && amount > 0 && amount <= maximum + 0.0005) {
        let destination = pushDestination(bard, target, Math.min(maximum, amount));
        if (destination) {
            let distance = Math.hypot(destination.x - target.document.x, destination.y - target.document.y) *
                canvas.grid.distance / canvas.grid.size;
            await pushInScene(bard, target, distance);
        } else ui.notifications.info("There is no open space for that push.");
    }
    let {actorUtils} = chrisPremades.utils;
    let available = () => session.valid() && walkSpeed(bard) > 0 && !actorUtils.hasUsedReaction(bard.actor) &&
        !MidiQOL.checkIncapacitated(bard.actor, false, false);
    let feedback = "";
    while (available()) {
        let point = await ask({...session, valid: available}, {title, reaction: reaction("follow"),
            content: "<p>Use your Reaction to walk up to <strong>" + walkSpeed(bard) + " " + units +
                "</strong> to an open space within " + feetLabel(5, scene) + " of the target. Pick a straight path at your current elevation.</p>" + feedback,
            point: {sceneId: scene.id, size: scene.grid.distance, label: title, icon: bard.document.texture.src}});
        if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y) || !available()) return;
        let end = followDestination(bard, target, point, walkSpeed(bard));
        if (!end) {
            feedback = "<p>That path or destination is unavailable. Choose a different space or cancel.</p>";
            continue;
        }
        let {x, y} = bard.document;
        let moved = await bard.document.move(end, {constrainOptions: {ignoreCost: true}});
        if (moved || x !== bard.document.x || y !== bard.document.y) await actorUtils.setReactionUsed(bard.actor);
        return;
    }
}
