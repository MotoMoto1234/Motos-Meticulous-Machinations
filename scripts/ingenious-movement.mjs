import {ask, buttons, promptSession} from "./prompts.mjs";

export const ingeniousMovementId = "ingeniousMovement";
export const managedMovement = "machinationsIngeniousMovement";
const range = 30;
const escape = value => foundry.utils.escapeHTML(String(value));
const optional = {presentation: "optional"};

export function hasIngeniousMovement(actor) {
    return actor.items?.some(item => item.type === "feat" &&
        (item.system.identifier === "ingenious-movement" ||
        item.flags?.["chris-premades"]?.info?.identifier === ingeniousMovementId)) ?? false;
}

function withinReach(source, target) {
    if (target.document.hidden && target !== source) return false;
    if (source === target) return true;
    const distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
    return distance >= 0 && distance <= range && chrisPremades.utils.tokenUtils.canSee(source, target);
}

function destinationFor(source, target, {x, y}) {
    const {document, w, h} = target;
    const snapped = document.getSnappedPosition({x: x - w / 2, y: y - h / 2});
    const position = {x: snapped.x, y: snapped.y};
    const center = document.getCenterPoint(position);
    const bounds = canvas.dimensions.sceneRect;
    if (!bounds.contains(position.x, position.y) ||
        !bounds.contains(position.x + w - 1, position.y + h - 1)) return;
    const distance = canvas.grid.measurePath([document.getCenterPoint(), center]).distance;
    if (!(distance > 0 && distance <= range) || source.checkCollision(center,
        {origin: source.document.getCenterPoint(), type: "sight", mode: "any"})) return;

    const occupied = canvas.tokens.placeables.some(token => token !== target &&
        token.document.elevation === document.elevation &&
        position.x < token.document.x + token.w && position.x + w > token.document.x &&
        position.y < token.document.y + token.h && position.y + h > token.document.y);
    if (!occupied) return position;
}

async function chooseDestination(session, source, target, valid) {
    const scene = source.document.parent;
    let feedback = "";
    while (valid()) {
        const point = await ask(session, {
            title: "Ingenious Movement",
            content: `Select a visible, unoccupied destination within 30 feet of <strong>${escape(target.name)}</strong>.
                The creature stays at its current elevation.${feedback}`,
            point: {sceneId: scene.id, size: scene.grid.distance, label: "Ingenious Movement (30 ft.)",
                icon: target.document.texture.src}
        });
        if (!point || !valid()) return;
        const destination = destinationFor(source, target, point);
        if (destination) {
            await target.document.update(destination, {teleport: true});
            return;
        }
        feedback = "<br>That space is occupied, out of range, or blocked from view. Choose another space or cancel.";
    }
}

export async function offerIngeniousMovement(source, flashRecipient, flashPending, sourceSession) {
    const scene = source.document.parent;
    const valid = () => flashPending() && canvas.scene === scene && scene.tokens.has(source.id) &&
        hasIngeniousMovement(source.actor);
    const artificer = {...sourceSession, valid};
    const declined = new Set();
    let feedback = "";
    while (valid()) {
        const targets = canvas.tokens.placeables.filter(target => target.actor && !declined.has(target.id) &&
            withinReach(source, target));
        targets.sort((a, b) => Number(b === flashRecipient) - Number(a === flashRecipient) ||
            Number(b === source) - Number(a === source));
        if (!targets.length) return;
        const choices = targets.map((target, index) => [target === source ? "Teleport Myself" : target.name, String(index)]);
        choices.push(["Skip Teleport", "decline"]);
        const choice = await buttons(artificer, "Ingenious Movement",
            `<strong class="mmm-reaction-heading">Ingenious Movement</strong>
            Teleport yourself or choose a willing creature you can see within 30 feet.${feedback}`, choices, optional);
        const target = targets[choice];
        if (!target || !valid()) return;
        const eligible = () => valid() && scene.tokens.has(target.id) && withinReach(source, target);
        if (target !== source) {
            const consent = await buttons(promptSession(target.actor, eligible), "Ingenious Movement",
                `<strong class="mmm-reaction-heading">Ingenious Movement</strong>
                ${escape(source.name)} offers to teleport you up to 30 feet. Do you accept?`,
                [["Accept Teleport", "accept"], ["Decline", "decline"]], optional);
            if (consent !== "accept" || !eligible()) {
                declined.add(target.id);
                feedback = "<br>Choose another creature or skip the teleport.";
                continue;
            }
        }
        await chooseDestination({...artificer, valid: eligible}, source, target, eligible);
        return;
    }
}

export function wrapIngeniousMovement(macroUtils) {
    const original = macroUtils.getMacro(ingeniousMovementId, "modern");
    if (!original?.midi?.actor) return;
    const actor = original.midi.actor.map(entry => entry.pass !== "rollFinished" ? entry : {
        ...entry,
        macro: args => {
            if (!args.workflow.workflowOptions?.[managedMovement]) return entry.macro(args);
        }
    });
    macroUtils.registerMacros([{...original, identifier: ingeniousMovementId, midi: {...original.midi, actor}}]);
}
