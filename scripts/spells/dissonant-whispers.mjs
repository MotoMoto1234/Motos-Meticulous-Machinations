import {ask, buttons} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {convertDistance} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {animate, banner, escape, mod, registerSpell, single, utils} from "./spell-prompts.mjs?mmm=4f20b322f76d35425579";

let resolved = new WeakSet();

function speed(token) {
    let movement = token.actor.system.attributes.movement;
    return convertDistance(movement.walk, movement.units, token.document.parent.grid.units);
}

function destination(token, source, point) {
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return;
    let doc = token.document;
    let position = {x: point.x - token.w / 2, y: point.y - token.h / 2};
    let {x, y} = canvas.grid.isGridless ? position : doc.getSnappedPosition(position);
    let end = {x, y, elevation: doc.elevation, action: "walk"};
    let center = doc.getCenterPoint(end);
    let away = pos => Math.hypot(pos.x - source.center.x, pos.y - source.center.y);
    let dot = (token.center.x - source.center.x) * (center.x - token.center.x) +
        (token.center.y - source.center.y) * (center.y - token.center.y);
    let rect = canvas.dimensions.sceneRect;
    if (dot < 0 || away(center) <= away(token.center) || !rect.contains(x, y) ||
        !rect.contains(x + token.w - 1, y + token.h - 1) ||
        token.checkCollision(center, {origin: token.center, type: "move", mode: "any"})) return;
    if (canvas.tokens.placeables.some(other => other !== token && other.document.elevation === doc.elevation &&
        x < other.document.x + other.w && x + token.w > other.document.x &&
        y < other.document.y + other.h && y + token.h > other.document.y)) return;
    let path = token.measureMovementPath([{x: doc.x, y: doc.y, elevation: doc.elevation, action: "walk"}, end], {preview: true});
    if (path.distance > 0 && Math.max(path.distance, path.cost ?? 0) <= speed(token) + 0.0001) return end;
}

async function flee(sender, {spell, source, victim}) {
    let item = fromUuidSync(spell);
    let from = fromUuidSync(source);
    let doc = fromUuidSync(victim);
    if (item?.flags?.[mod]?.spell !== "dissonantWhispers" || !ownsActor(sender, item.actor) ||
        from?.documentName !== "Token" || from.actor !== item.actor || doc?.documentName !== "Token" ||
        !doc.isOwner || from.parent !== doc.parent) return false;
    let token = doc.object;
    let caster = from.object;
    let scene = doc.parent;
    let valid = () => doc.isOwner && fromUuidSync(victim) === doc && fromUuidSync(source) === from;
    let session = {userId: game.user.id, actorName: doc.name, valid};
    let canPick = token && caster && scene === canvas.scene && speed(token) > 0;
    let choices = canPick ? [["Pick a straight path", "pick"], ["Use the ruler", "manual"]] : [["Use the ruler", "manual"]];
    let answer = await buttons(session, item.name, "<p><strong>" + escape(doc.name) +
        "</strong> uses its Reaction. Move as far as possible away from " + escape(from.name) +
        " by the safest route. Use the ruler for turns, hazards or other movement modes.</p>" +
        (canPick ? "<p>Walking speed · " + speed(token) + " " + escape(scene.grid.units) + "</p>" : ""),
        choices, {reaction: banner(item, "flee"), notice: true});
    if (!valid() || !canPick || answer !== "pick") return answer === "manual";
    let {x, y} = doc;
    let point = await ask(session, {title: item.name, point: {sceneId: scene.id, size: scene.grid.distance,
        label: "Safest route away", icon: doc.texture.src}}, {notice: true});
    if (!valid() || canvas.scene !== scene || doc.x !== x || doc.y !== y || MidiQOL.checkIncapacitated(doc.actor, false, false)) return false;
    let end = destination(token, caster, point);
    if (!end) {
        ui.notifications.warn("Choose a safe route away with the ruler. No automatic movement was made.");
        return false;
    }
    await doc.move(end, {constrainOptions: {ignoreCost: true}});
    return doc.x !== x || doc.y !== y;
}

registerRequest("dissonantWhispersFlee", flee);

async function resolve({workflow}) {
    let target = single(workflow);
    if (workflow.aborted || resolved.has(workflow) || !target?.actor || !workflow.failedSaves.has(target)) return;
    resolved.add(workflow);
    animate(workflow, target, "#df88ff");
    let {actorUtils, socketUtils} = utils();
    let actor = target.actor;
    if (actorUtils.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false) ||
        actor.statuses.has("dead") || !workflow.token) return;
    await actorUtils.setReactionUsed(actor);
    let user = socketUtils.firstOwner(actor, true);
    let handled = user && await requestUser(user, "dissonantWhispersFlee", {spell: workflow.item.uuid,
        source: workflow.token.document.uuid, victim: target.document.uuid}).catch(() => false);
    if (!handled) ui.notifications.warn("Dissonant Whispers spent the Reaction. Resolve the safest route manually.");
}

registerSpell("dissonantWhispers", "Dissonant Whispers", "1.0", "daze", {rollFinished: resolve});
