import {buttons, promptSession} from "./prompts.mjs";
import {hasIngeniousMovement, managedMovement, offerIngeniousMovement, wrapIngeniousMovement} from "./ingenious-movement.mjs";
import {defersSaveReactions, registerSaveReactions} from "./save-reactions.mjs";
import {registerRequest, requestUser} from "./user-requests.mjs";
import {confirmGMAction} from "./spend-permissions.mjs";

const moduleId = "motos-meticulous-machinations";
const cprId = "chris-premades";
const flashId = "flashOfGenius";
const setting = "flashOfGeniusRequests";
const socketAction = "useMachinationsFlashOfGenius";
const offeredSaves = new WeakSet();
const claims = new Map();

const cpr = () => chrisPremades.utils;
const enabled = () => game.settings.get(moduleId, setting);
const escape = value => foundry.utils.escapeHTML(String(value));

function findFlash(actor) {
    const item = cpr().itemUtils.getItemByIdentifier(actor, flashId);
    if (!item?.flags[cprId]?.macros?.save?.includes(flashId) || !(item.system.uses.value > 0)) return;
    return item;
}

function candidateFor(source, target, allowHidden) {
    if (!source?.actor || source.document.parent !== target.document.parent ||
        (!allowHidden && source.document.hidden)) return;
    const actor = source.actor;
    const item = findFlash(actor);
    if (!item || MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false)) return;
    const activity = cpr().itemUtils.getActivity(item, "utility");
    if (!activity || activity.canUse === false) return;

    const self = actor.uuid === target.actor.uuid;
    if (!self) {
        const disposition = source.document.disposition;
        const {NEUTRAL, SECRET} = CONST.TOKEN_DISPOSITIONS;
        if (disposition !== target.document.disposition || disposition === NEUTRAL || disposition === SECRET) return;
        const distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
        const range = Number(activity.range.value) || 30;
        if (distance < 0 || distance > range || !cpr().tokenUtils.canSee(source, target)) return;
    } else if (source.id !== target.id) return;

    const ability = cpr().itemUtils.getConfig(item, "ability") || "int";
    const bonus = Math.max(1, Number(actor.system.abilities[ability]?.mod) || 0);
    return {source, item, activity, bonus, self};
}

function savingThrowPending(workflowId, target) {
    if (!workflowId) return true;
    const workflow = MidiQOL.Workflow?.getWorkflow(workflowId);
    return !workflow || (!workflow.aborted && !workflow.tokenSaves?.[target.id] &&
        !workflow.tokenSaves?.[target.document.uuid] &&
        workflow.currentAction === workflow.WorkflowState_WaitForSaves);
}

function commitFlash(sender, {sourceUuid, targetUuid, itemId, bonus, workflowId}) {
    if (!game.user.isGM || game.user.id !== game.users.activeGM?.id || !enabled()) return;
    const source = fromUuidSync(sourceUuid)?.object;
    const target = fromUuidSync(targetUuid)?.object;
    if (!source?.actor || !target?.actor || !canvas.ready) return;
    const uuid = source.actor.uuid;
    const previous = claims.get(uuid);
    const claim = (async () => {
        if (previous) await previous.catch(() => {});
        const pending = () => enabled() && canvas.scene?.id === target.document.parent.id &&
            savingThrowPending(workflowId, target);
        const available = () => {
            if (!pending()) return;
            const current = candidateFor(source, target, true);
            if (current?.item.id === itemId && current.bonus === bonus) return current;
        };
        const candidate = available();
        if (!candidate || !await confirmGMAction(sender, source.actor, "Run the Flash of Genius activity as GM and spend its use and Reaction")) return;
        const artificer = promptSession(source.actor, () => !!available());
        if (!candidate.self) {
            const approval = await buttons(artificer, "Flash of Genius",
                `<strong class="mmm-reaction-heading">Flash of Genius</strong>
                ${escape(target.actor.name)} requests your help. Spend your Reaction and one use to give their save <strong>+${bonus}</strong>?`,
                [["Use Flash of Genius", "accept"], ["Decline", "decline"]], {presentation: "optional"});
            if (approval !== "accept") return;
        }
        const current = available();
        if (!current) return;
        const spent = Number(current.item.system.uses.spent ?? 0);
        const movement = hasIngeniousMovement(source.actor);
        // Run the real item so Midi spends the Reaction and CPR listeners still see the use.
        const result = await MidiQOL.completeActivityUse(current.activity.uuid, {
            consume: {resources: true, spellSlot: false},
            midiOptions: {
                ignoreUserTargets: true,
                targetUuids: [targetUuid],
                workflowOptions: {targetConfirmation: "never", [managedMovement]: movement}
            }
        }, {configure: false});
        if (result && !result.aborted && Number(current.item.system.uses.spent ?? 0) > spent) {
            if (movement) {
                try {
                    await offerIngeniousMovement(source, target, pending, artificer);
                } catch (error) {
                    console.warn("Machinations could not complete Ingenious Movement", error);
                }
            }
            return bonus;
        }
    })();
    claims.set(uuid, claim);
    return claim.finally(() => {
        if (claims.get(uuid) === claim) claims.delete(uuid);
    });
}

async function useFlash(candidate, target, workflowId) {
    const gm = game.users.activeGM;
    if (!gm?.active || gm.viewedScene !== target.document.parent.id) return;
    const data = {
        sourceUuid: candidate.source.document.uuid,
        targetUuid: target.document.uuid,
        itemId: candidate.item.id,
        bonus: candidate.bonus,
        workflowId
    };
    try {
        if (gm.id === game.user.id) return await commitFlash(game.user, data);
        return await requestUser(gm.id, socketAction, data);
    } catch (error) {
        console.warn("Machinations could not complete Flash of Genius", error);
    }
}

function blindSave({roll, saveId, message}) {
    const mode = roll.options.rollMode ?? message?.rollMode;
    if (mode === "blindroll" || message?.data?.blind ||
        foundry.utils.getProperty(message?.data ?? {}, "flags.midi-qol.obscureRoll")) return true;
    const blind = MidiQOL.configSettings().rollSavesBlind ?? [];
    return mode !== "selfroll" && (blind.includes("all") || blind.includes(saveId));
}

function knownDC(target) {
    return target !== undefined && target !== null && target !== "" && Number.isFinite(Number(target));
}

async function offerFlash(trigger) {
    const {roll, config, sourceActor, actor} = trigger;
    if (offeredSaves.has(config) || config.midiOptions?.simulate || roll.isSuccess ||
        roll.total >= Number(roll.options.target)) return;
    offeredSaves.add(config);
    const die = roll.terms?.[0];
    const face = die?.results?.find(result => result.active)?.result;
    if (face !== undefined && MidiQOL.checkRule("criticalSaves") &&
        (face <= (die.options?.fumble ?? 1) || face >= (die.options?.critical ?? 20))) return;

    const recipient = sourceActor ?? actor;
    const rollToken = roll.data?.token?.object ?? roll.data?.token;
    const target = rollToken?.actor?.uuid === recipient.uuid && rollToken.document
        ? rollToken : cpr().actorUtils.getFirstToken(recipient);
    const blind = blindSave(trigger);
    const workflowId = config.midiOptions?.workflowId;
    return requestFlash(roll, target, {
        total: roll.total, needed: Number(roll.options.target) - roll.total, workflowId,
        canSeeHidden: game.user.isGM || blind,
        userId: blind ? game.users.activeGM?.id : undefined
    });
}

async function offerAcceptedFlash(workflow, target, result, context, mode, rollerId, valid) {
    if (!enabled()) return;
    let roll = result[0];
    let targetKnown = knownDC(roll.options.target);
    let dc = Number(targetKnown ? roll.options.target : context.rollDC);
    let total = result.reduce((sum, part) => sum + part.total, 0);
    if (!Number.isFinite(dc) || total >= dc) return;
    let {isCritical, isFumble} = workflow.determineCriticalOrFumble(roll, total);
    if (MidiQOL.checkRule("criticalSaves") && (isCritical || isFumble)) return;
    if (workflow.checkSculptOrCarefulSpells(target)) return;
    let cover = await workflow.calculateCoverSaveBonus(target, context.template, context.rollAbility);
    total += Math.max(0, cover);
    if (total >= dc || !valid()) return;
    let userId = mode === "blindroll" || !targetKnown ? game.users.activeGM?.id : rollerId;
    let adjusted = await requestFlash(roll, target, {
        total, needed: dc - total, workflowId: workflow.id, userId, valid,
        canSeeHidden: !!game.users.get(userId)?.isGM
    });
    if (!adjusted) return;
    result[0] = adjusted;
    let index = workflow.saveResults?.indexOf(roll) ?? -1;
    if (index >= 0) workflow.saveResults[index] = adjusted;
}

async function requestFlash(roll, target, {total, needed, workflowId, userId, canSeeHidden, valid: pending = () => true}) {
    let scene = target?.document?.parent;
    let gm = game.users.activeGM;
    if (!scene || !canvas.ready || scene.id !== canvas.scene?.id || !gm?.active || gm.viewedScene !== scene.id) return;
    let recipient = target.actor;
    let valid = () => enabled() && pending() && canvas.scene?.id === scene.id && scene.tokens.has(target.id) &&
        savingThrowPending(workflowId, target);
    const session = promptSession(recipient, valid);
    if (userId) session.userId = userId;
    const declined = new Set();
    let feedback = "";

    while (valid()) {
        const candidates = new Map();
        for (const doc of scene.tokens.values()) {
            const source = doc.object;
            if (!source?.actor || declined.has(source.actor.uuid) || candidates.has(source.actor.uuid)) continue;
            const candidate = candidateFor(source, target, canSeeHidden);
            if (candidate?.bonus >= needed) candidates.set(source.actor.uuid, candidate);
        }
        if (!candidates.size) return;
        const list = [...candidates.values()].sort((a, b) => Number(b.self) - Number(a.self));
        const choices = list.map(({source, bonus, self}, index) =>
            [self ? `Use My Flash of Genius (+${bonus})` : `Ask ${source.name} for Flash of Genius (+${bonus})`, String(index)]);
        choices.push(["Continue Without a Bonus", "decline"]);
        const content = `<span class="dice-roll"><span class="dice-result"><strong class="dice-total">${escape(total)}</strong></span></span>
            <strong class="mmm-reaction-heading">Request a Reaction</strong>
            Ask an ally to help with this save. They decide whether to spend their Reaction.${feedback}`;
        const choice = await buttons(session, `${recipient.name} - Saving Throw`, content, choices, {presentation: "optional"});
        const selected = list[choice];
        if (!selected || !valid()) return;
        declined.add(selected.source.actor.uuid);
        const bonusRoll = await new Roll(String(selected.bonus)).evaluate();
        if (await useFlash(selected, target, workflowId)) return MidiQOL.addRollTo(roll, bonusRoll);
        feedback = "<br>Your request was declined or is no longer available.";
    }
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "Flash of Genius Reaction Requests",
        hint: "Offer Flash of Genius to the roller on a failed saving throw with a known DC. The artificer is asked only if the roller requests help.",
        scope: "world",
        config: true,
        restricted: true,
        type: Boolean,
        default: false
    });
});

registerRequest(socketAction, commitFlash);

Hooks.once("ready", () => {
    const {macroUtils} = globalThis.chrisPremades?.utils ?? {};
    const original = macroUtils?.getMacro(flashId, "modern");
    if (!original?.save?.some(entry => entry.pass === "sceneBonus" && typeof entry.macro === "function")) {
        registerSaveReactions(async () => {});
        return;
    }
    const save = original.save.map(entry => {
        if (!["bonus", "sceneBonus"].includes(entry.pass)) return entry;
        return {...entry, macro: async args => {
            if (!enabled()) return entry.macro(args);
            if (defersSaveReactions(args.trigger.config)) return;
            if (!knownDC(args.trigger.roll.options.target)) return entry.macro(args);
            return offerFlash(args.trigger);
        }};
    });
    macroUtils.registerMacros([{...original, identifier: flashId, save}]);
    wrapIngeniousMovement(macroUtils);
    registerSaveReactions(offerAcceptedFlash);
});
