import {bendRolledD20} from "./wild-magic-luck.mjs";

let moduleId = "motos-meticulous-machinations";
let requestKey = "mmmAcceptedSaveReactions";
let pendingSaves = new WeakMap();

export function defersSaveReactions(config) {
    return !!config?.workflowOptions?.[requestKey];
}

export function stampSaveReactionRolls(rolls, config, message) {
    let request = config?.workflowOptions?.[requestKey];
    if (!request) return false;
    let mode = message.rollMode ?? game.settings.get("core", "rollMode");
    let obscure = !!foundry.utils.getProperty(message.data ?? {}, "flags.midi-qol.obscureRoll");
    for (let roll of rolls) {
        roll.options[requestKey] = {request, mode, obscure, userId: game.user.id};
    }
    return true;
}

function queueSave(wrapped, target, details, whisper, showRoll, showDialog, simulate) {
    if (simulate || details.rollType !== "save" || !target.document?.uuid) {
        return wrapped(target, details, whisper, showRoll, showDialog, simulate);
    }
    let requests = pendingSaves.get(this);
    if (!requests) pendingSaves.set(this, requests = new Map());
    let request = foundry.utils.randomID();
    requests.set(target.document.uuid, request);
    return wrapped(target, {
        ...details,
        workflowOptions: {...details.workflowOptions, [requestKey]: request}
    }, whisper, showRoll, showDialog, simulate);
}

export function registerSaveReactions(offerFlash) {
    let workflow = globalThis.MidiQOL?.Workflow?.prototype;
    if (typeof workflow?.createStandardSaveRoll !== "function" ||
        typeof workflow.processTargetSaveResult !== "function") return;
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.processTargetSaveResult",
        async function (wrapped, target, result, context) {
            let requests = pendingSaves.get(this);
            let targetUuid = target.document?.uuid;
            let request = requests?.get(targetUuid);
            let roll = result[0];
            let receipt = roll?.options?.[requestKey];
            if (request && receipt?.request === request) {
                requests.delete(targetUuid);
                let scene = target.document.parent;
                let phase = this.currentAction;
                let valid = () => !this.aborted && this.currentAction === phase &&
                    canvas.ready && canvas.scene?.id === scene?.id && scene.tokens.has(target.id);
                if (roll.validD20Roll && Number.isFinite(roll.total) && valid()) {
                    let mode = roll.options.rollMode ?? receipt.mode;
                    let ability = roll.options.midiChosenId ?? context.rollAbility;
                    let blindSaves = MidiQOL.configSettings().rollSavesBlind ?? [];
                    if (receipt.obscure || (mode !== "selfroll" && (blindSaves.includes("all") ||
                        blindSaves.includes(ability)))) mode = "blindroll";
                    let rollerId = receipt.userId;
                    try {
                        await bendRolledD20(roll, target.actor, target, mode, valid, rollerId);
                    } catch (error) {
                        console.warn("Machinations could not apply Bend Luck to the accepted save", error);
                    }
                    try {
                        if (valid()) await offerFlash(this, target, result, context, mode, rollerId, valid);
                    } catch (error) {
                        console.warn("Machinations could not apply Flash of Genius to the accepted save", error);
                    }
                }
            }
            return wrapped(target, result, context);
        }, "WRAPPER");
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.createStandardSaveRoll", queueSave, "WRAPPER");
}
