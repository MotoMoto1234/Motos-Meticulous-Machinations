import {resolveCarefulSave} from "../classes/sorcerer/careful-spell.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {bendRolledD20} from "../classes/sorcerer/wild-magic/wild-magic-luck.mjs?mmm=fcf2b8787cae4e4d8ac9";

let moduleId = "motos-meticulous-machinations";
let requestKey = "mmmAcceptedSaveReactions";
let pendingRequest = Symbol("pendingSaveReaction");
let offerFlash;

export function registerAcceptedFlash(handler) {
    offerFlash = handler;
}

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
    let saved = this.targetSaveDetails?.[target.document?.uuid];
    if (simulate || details.rollType !== "save" || !saved) {
        return wrapped(target, details, whisper, showRoll, showDialog, simulate);
    }
    let request = foundry.utils.randomID();
    saved[pendingRequest] = request;
    return wrapped(target, {
        ...details,
        workflowOptions: {...details.workflowOptions, [requestKey]: request}
    }, whisper, showRoll, showDialog, simulate);
}

export function knownDC(target) {
    return target !== undefined && target !== null && target !== "" && Number.isFinite(Number(target));
}

async function assessSave(workflow, target, result, context) {
    let roll = result[0];
    let targetKnown = knownDC(roll.options.target);
    let dc = Number(targetKnown ? roll.options.target : context.rollDC);
    let total = result.reduce((sum, part) => sum + part.total, 0);
    if (!Number.isFinite(dc) || !Number.isFinite(total) || total >= dc) return;
    if (MidiQOL.checkRule("criticalSaves")) {
        let {isCritical, isFumble} = workflow.determineCriticalOrFumble(roll, total);
        if (isCritical || isFumble) return;
    }
    if (workflow.checkSculptOrCarefulSpells(target)) return;
    let cover = await workflow.calculateCoverSaveBonus(target, context.template, context.rollAbility);
    let extra = total - roll.total + Math.max(0, cover);
    if (roll.total + extra < dc) return {dc, targetKnown, extra};
}

async function offerSaveReactions(workflow, target, result, context, receipt) {
    let roll = result[0];
    let scene = target.document.parent;
    let phase = workflow.currentAction;
    let valid = () => !workflow.aborted && workflow.currentAction === phase &&
        canvas.ready && canvas.scene?.id === scene?.id && scene.tokens.has(target.id);
    if (!roll.validD20Roll || !Number.isFinite(roll.total) || !valid()) return;

    let mode = roll.options.rollMode ?? receipt.mode;
    let ability = roll.options.midiChosenId ?? context.rollAbility;
    let blindSaves = MidiQOL.configSettings().rollSavesBlind ?? [];
    if (receipt.obscure || (mode !== "selfroll" && (blindSaves.includes("all") ||
        blindSaves.includes(ability)))) mode = "blindroll";

    let rollerId = receipt.userId;
    let assessment;
    let getSave = () => assessment ??= assessSave(workflow, target, result, context);
    try {
        await bendRolledD20(roll, target.actor, target, mode, {valid, rollerId, getSave});
    } catch (error) {
        console.warn("Machinations could not apply Bend Luck to the accepted save", error);
    }
    try {
        if (valid()) await offerFlash?.({workflow, target, result, getSave, mode, rollerId, valid});
    } catch (error) {
        console.warn("Machinations could not apply Flash of Genius to the accepted save", error);
    }
}

Hooks.once("ready", () => {
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.processTargetSaveResult",
        async function (wrapped, target, result, context) {
            let details = this.targetSaveDetails?.[target.document.uuid];
            let receipt = result[0]?.options?.[requestKey];
            let accepted = !!receipt?.request && receipt.request === details?.[pendingRequest];
            if (accepted) delete details[pendingRequest];
            if (await resolveCarefulSave(this, target, result[0], context.rollDC)) return;
            if (accepted) await offerSaveReactions(this, target, result, context, receipt);
            return wrapped(target, result, context);
        }, "MIXED");
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.createStandardSaveRoll", queueSave, "WRAPPER");
});
