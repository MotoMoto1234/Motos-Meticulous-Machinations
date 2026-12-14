import {withinFeet, feetLabel} from "../../../lib/utilities/distance.mjs?mmm=2fbf96c57a942fd1079a";
import {ask, buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=2fbf96c57a942fd1079a";

let ingeniousMovementId = "ingeniousMovement";
export let managedMovement = "machinationsIngeniousMovement";
let range = 30;
let escape = value => foundry.utils.escapeHTML(String(value));

function isMovementFeature(item) {
    return item?.type === "feat" &&
        (item.system.identifier === "ingenious-movement" ||
        item.flags?.["chris-premades"]?.info?.identifier === ingeniousMovementId);
}

export function findIngeniousMovement(actor) {
    return actor.items.find(isMovementFeature);
}

function withinReach(source, target) {
    if (target.document.hidden && target !== source) return false;
    if (source === target) return true;
    let distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
    return withinFeet(distance, range, source.document.parent) && chrisPremades.utils.tokenUtils.canSee(source, target);
}

function destinationFor(source, target, {x, y}) {
    let {document, w, h} = target;
    let snapped = document.getSnappedPosition({x: x - w / 2, y: y - h / 2});
    let position = {x: snapped.x, y: snapped.y};
    let center = document.getCenterPoint(position);
    let bounds = canvas.dimensions.sceneRect;
    if (!bounds.contains(position.x, position.y) ||
        !bounds.contains(position.x + w - 1, position.y + h - 1)) return;
    let distance = canvas.grid.measurePath([document.getCenterPoint(), center]).distance;
    if (!(distance > 0 && withinFeet(distance, range, document.parent)) || source.checkCollision(center,
        {origin: source.document.getCenterPoint(), type: "sight", mode: "any"})) return;

    let occupied = canvas.tokens.placeables.some(token => token !== target &&
        token.document.elevation === document.elevation &&
        position.x < token.document.x + token.w && position.x + w > token.document.x &&
        position.y < token.document.y + token.h && position.y + h > token.document.y);
    if (!occupied) return position;
}

async function chooseDestination(session, source, target, img) {
    let scene = source.document.parent;
    let feedback = "";
    while (session.valid()) {
        let point = await ask(session, {
            title: "Ingenious Movement",
            reaction: {feature: ingeniousMovementId, stage: "destination", subtitle: "Plot the Landing", img},
            content: `Select a visible, unoccupied destination within ${feetLabel(range, scene)} of <strong>${escape(target.name)}</strong>.
                The creature stays at its current elevation.${feedback}`,
            point: {sceneId: scene.id, size: scene.grid.distance, label: `Ingenious Movement (${feetLabel(range, scene)})`,
                icon: target.document.texture.src}
        });
        if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y) || !session.valid()) return;
        let destination = destinationFor(source, target, point);
        if (destination) {
            await target.document.move({...destination, elevation: target.document.elevation, action: "displace"});
            return;
        }
        feedback = "<br>That space is occupied, out of range, or blocked from view. Choose another space or cancel.";
    }
}

export async function offerIngeniousMovement(source, flashRecipient, flashPending, sourceSession, feature) {
    let scene = source.document.parent;
    let valid = () => flashPending() && canvas.scene === scene && scene.tokens.has(source.id) &&
        isMovementFeature(source.actor?.items.get(feature.id));
    let artificer = {...sourceSession, valid};
    let declined = new Set();
    let feedback = "";
    while (valid()) {
        let targets = canvas.tokens.placeables.filter(target => target.actor && !declined.has(target.id) &&
            withinReach(source, target));
        targets.sort((a, b) => Number(b === flashRecipient) - Number(a === flashRecipient) ||
            Number(b === source) - Number(a === source));
        if (!targets.length) return;
        let choices = targets.map((target, index) => [target === source ? "Teleport Myself" : target.name, String(index), {image: target.document.texture?.src}]);
        choices.push(["Skip Teleport", "decline"]);
        let img = feature.img;
        let choice = await buttons(artificer, "Ingenious Movement",
            `<p>Teleport yourself or choose a willing creature you can see within <strong>${feetLabel(range, scene)}</strong>.${feedback}</p>`, choices,
            {reaction: {feature: ingeniousMovementId, stage: "choose", subtitle: "A Flash of Inspiration", img}});
        let target = targets[choice];
        if (!target || !valid()) return;
        let eligible = () => valid() && scene.tokens.has(target.id) && withinReach(source, target);
        if (target !== source) {
            let consent = await buttons(promptSession(target.actor, eligible), "Ingenious Movement",
                `<p><strong>${escape(source.name)}</strong> offers to teleport you up to <strong>${feetLabel(range, scene)}</strong>. They choose the destination. Accepting costs you no Action or Reaction.</p>`,
                [["Accept Teleport", "accept"], ["Decline", "decline"]], {rollMode: artificer.rollMode,
                    reaction: {feature: ingeniousMovementId, stage: "consent", subtitle: "A Sudden Shift", img}});
            if (consent !== "accept" || !eligible()) {
                declined.add(target.id);
                feedback = "<br>Choose another creature or skip the teleport.";
                continue;
            }
        }
        await chooseDestination({...artificer, valid: eligible}, source, target, img);
        return;
    }
}

export function wrapIngeniousMovement(macroUtils) {
    let original = macroUtils.getMacro(ingeniousMovementId, "modern");
    if (!original?.midi?.actor) return;
    let actor = original.midi.actor.map(entry => entry.pass !== "rollFinished" ? entry : {
        ...entry,
        macro: args => {
            if (!args.workflow.workflowOptions?.[managedMovement]) return entry.macro(args);
        }
    });
    macroUtils.registerMacros([{...original, identifier: ingeniousMovementId, midi: {...original.midi, actor}}]);
}
