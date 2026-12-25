import {resolveCarefulSave} from "../classes/sorcerer/careful-spell.mjs?mmm=4f20b322f76d35425579";
import {bendRolledD20} from "../classes/sorcerer/wild-magic/wild-magic-luck.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let requestKey = "mmmAcceptedSaveReactions";
let pendingRequest = Symbol("pendingSaveReaction");
let offerFlash;
let offerCountercharm;
let offerResistance;
let offerInured;
let offerLegendary;
let offerResolve;
let simulated = new WeakSet();

export function registerLegendaryResolve(handler) {
    offerResolve = handler;
}

export function registerLegendaryResistance(handler) {
    offerLegendary = handler;
}

export function registerSpellResistance(handler) {
    offerResistance = handler;
}

export function registerInuredToMagic(handler) {
    offerInured = handler;
}

export function registerAcceptedFlash(handler) {
    offerFlash = handler;
}

export function registerCountercharm(handler) {
    offerCountercharm = handler;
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
    if (simulate && saved) simulated.add(saved);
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

async function assessSave(workflow, target, result, context, legendary = false) {
    let roll = result[0];
    let targetKnown = knownDC(roll.options.target);
    let dc = Number(targetKnown ? roll.options.target : context.rollDC);
    let total = result.reduce((sum, part) => sum + part.total, 0);
    if (!Number.isFinite(dc) || !Number.isFinite(total)) return;
    let failedCritical = false;
    if (MidiQOL.checkRule("criticalSaves")) {
        let {isCritical, isFumble} = workflow.determineCriticalOrFumble(roll, total);
        if (isCritical || (isFumble && !legendary)) return;
        failedCritical = isFumble;
    }
    if ((!failedCritical && total >= dc) || workflow.checkSculptOrCarefulSpells(target)) return;
    let cover = await workflow.calculateCoverSaveBonus(target, context.template, context.rollAbility);
    let extra = total - roll.total + Math.max(0, cover);
    if (cover !== Infinity && (failedCritical || roll.total + extra < dc)) return {dc, targetKnown, extra};
}

async function offerSaveReactions(workflow, target, result, context, receipt) {
    let roll = result[0];
    let scene = target.document.parent;
    let phase = workflow.currentAction;
    let details = workflow.targetSaveDetails?.[target.document.uuid];
    let request = details?.[pendingRequest];
    let valid = () => !workflow.aborted && workflow.currentAction === phase &&
        workflow.targetSaveDetails?.[target.document.uuid] === details && details?.[pendingRequest] === request &&
        canvas.ready && canvas.scene?.id === scene?.id && scene.tokens.has(target.id);
    if (!roll.validD20Roll || !Number.isFinite(roll.total) || !valid()) return;

    let mode = roll.options.rollMode ?? receipt?.mode ?? game.settings.get("core", "rollMode");
    let ability = roll.options.midiChosenId ?? context.rollAbility;
    let blindSaves = MidiQOL.configSettings().rollSavesBlind ?? [];
    if (receipt?.obscure || (mode !== "selfroll" && (blindSaves.includes("all") ||
        blindSaves.includes(ability)))) mode = "blindroll";

    let rollerId = receipt?.userId;
    if (receipt) {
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
    if (!details || !valid()) return;
    let save = context.rollType === "save";
    if (save && receipt) {
        try {
            await offerCountercharm?.({workflow, target, result, details, mode, rollerId, valid,
                getSave: () => assessSave(workflow, target, result, context, true)});
        } catch (error) {
            console.warn("Machinations could not apply Countercharm to the accepted save", error);
        }
    }
    if (!valid()) return;
    if (save && details.isMagicSave) {
        try {
            await offerInured?.({workflow, target, result, details, mode, rollerId, valid,
                getSave: () => assessSave(workflow, target, result, context)});
        } catch (error) {
            console.warn("Machinations could not apply Inured to Magic to the accepted save", error);
        }
        if (!valid()) return;
        try {
            await offerResistance?.({workflow, target, result, details, mode, rollerId, valid,
                getSave: () => assessSave(workflow, target, result, context)});
        } catch (error) {
            console.warn("Machinations could not apply Spell Resistant to the accepted save", error);
        }
    }
    if (save && valid()) {
        try {
            if (await offerLegendary?.({workflow, target, result, details, mode, rollerId, valid,
                getSave: () => assessSave(workflow, target, result, context, true)})) return true;
        } catch (error) {
            console.warn("Machinations could not apply Legendary Resistance", error);
        }
    }
    if (offerResolve && valid()) {
        let current = result[0];
        try {
            return await offerResolve({target, details, roll: current, context, valid: () => valid() && result[0] === current,
                getSave: () => assessSave(workflow, target, result, context, true)});
        } catch (error) {
            console.warn("Machinations could not apply Legendary Resolve", error);
        }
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
            let alternate = details && !receipt?.request && !simulated.has(details) && !this.simulateSave &&
                (offerResolve || (context.rollType === "save" && (offerLegendary || ((offerInured || offerResistance) && details.isMagicSave))));
            let success = (accepted || alternate) && await offerSaveReactions(this, target, result, context, receipt);
            if (!success) return wrapped(target, result, context);
            let original = this.checkSculptOrCarefulSpells;
            let own = Object.hasOwn(this, "checkSculptOrCarefulSpells");
            this.checkSculptOrCarefulSpells = token => token === target || original.call(this, token);
            try {
                return await wrapped(target, result, context);
            } finally {
                if (own) this.checkSculptOrCarefulSpells = original;
                else delete this.checkSculptOrCarefulSpells;
            }
        }, "MIXED");
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.createStandardSaveRoll", queueSave, "WRAPPER");
});
