import {withinFeet, rangeInFeet} from "../../lib/utilities/distance.mjs?mmm=2fbf96c57a942fd1079a";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=2fbf96c57a942fd1079a";
import {findIngeniousMovement, managedMovement, offerIngeniousMovement, wrapIngeniousMovement} from "./cartographer/ingenious-movement.mjs?mmm=2fbf96c57a942fd1079a";
import {defersSaveReactions, knownDC, registerAcceptedFlash} from "../../game-mechanics/save-reactions.mjs?mmm=2fbf96c57a942fd1079a";
import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=2fbf96c57a942fd1079a";
import {confirmGMAction} from "../../lib/utilities/spend-permissions.mjs?mmm=2fbf96c57a942fd1079a";

let moduleId = "motos-meticulous-machinations";
let cprId = "chris-premades";
let flashId = "flashOfGenius";
let setting = "flashOfGeniusRequests";
let socketAction = "useMachinationsFlashOfGenius";
let offeredSaves = new WeakSet();
let claims = new Map();

let cpr = () => chrisPremades.utils;
let enabled = () => game.settings.get(moduleId, setting);
let escape = value => foundry.utils.escapeHTML(String(value));

function findFlash(actor) {
    let item = cpr().itemUtils.getItemByIdentifier(actor, flashId);
    if (!item?.flags[cprId]?.macros?.save?.includes(flashId) || !(item.system.uses.value > 0)) return;
    return item;
}

function candidateFor(source, target, allowHidden) {
    if (!source?.actor || source.document.parent !== target.document.parent ||
        (!allowHidden && source.document.hidden)) return;
    let actor = source.actor;
    let self = actor.uuid === target.actor.uuid;
    if (self) {
        if (source.id !== target.id) return;
    } else {
        let disposition = source.document.disposition;
        let {NEUTRAL, SECRET} = CONST.TOKEN_DISPOSITIONS;
        if (disposition !== target.document.disposition || disposition === NEUTRAL || disposition === SECRET) return;
    }

    let item = findFlash(actor);
    if (!item || MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false)) return;
    let activity = cpr().itemUtils.getActivity(item, "utility");
    if (!activity || activity.canUse === false) return;

    if (!self) {
        let distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
        let range = rangeInFeet(activity.range, 30);
        if (!withinFeet(distance, range, source.document.parent) || !cpr().tokenUtils.canSee(source, target)) return;
    }

    let ability = cpr().itemUtils.getConfig(item, "ability") || "int";
    let bonus = Math.max(1, Number(actor.system.abilities[ability]?.mod) || 0);
    return {source, item, activity, bonus, self};
}

function savingThrowPending(workflowId, target) {
    if (!workflowId) return true;
    let workflow = MidiQOL.Workflow?.getWorkflow(workflowId);
    return !workflow || (!workflow.aborted && workflow.currentAction === workflow.WorkflowState_WaitForSaves &&
        !workflow.tokenSaves?.[target.document.uuid]);
}

function commitFlash(sender, {sourceUuid, targetUuid, itemId, bonus, workflowId, rollMode}) {
    if (!game.user.isGM || game.user.id !== game.users.activeGM?.id || !enabled()) return;
    let source = fromUuidSync(sourceUuid)?.object;
    let target = fromUuidSync(targetUuid)?.object;
    if (!source?.actor || !target?.actor || !canvas.ready) return;
    let uuid = source.actor.uuid;
    let previous = claims.get(uuid);
    let claim = (async () => {
        if (previous) await previous.catch(() => {});
        let pending = () => enabled() && canvas.scene?.id === target.document.parent.id &&
            savingThrowPending(workflowId, target);
        let available = () => {
            if (!pending()) return;
            let current = candidateFor(source, target, true);
            if (current?.item.id === itemId && current.bonus === bonus) return current;
        };
        let candidate = available();
        if (!candidate || !await confirmGMAction(sender, source.actor, "Run the Flash of Genius activity as GM and spend its use and Reaction")) return;
        let artificer = promptSession(source.actor, () => !!available());
        artificer.rollMode = rollMode;
        if (!candidate.self) {
            let approval = await buttons(artificer, "Flash of Genius",
                `<p>${escape(target.actor.name)} requests your help. Spend your Reaction and one use to give their save <strong>+${bonus}</strong>?</p>`,
                [["Use Flash of Genius", "accept"], ["Decline", "decline"]], {reaction: {feature: flashId, stage: "owner", img: candidate.item.img}});
            if (approval !== "accept") return;
        }
        let current = available();
        if (!current) return;
        let spent = Number(current.item.system.uses.spent ?? 0);
        let movement = findIngeniousMovement(source.actor);
        let result = await MidiQOL.completeActivityUse(current.activity.uuid, {
            consume: {resources: true, spellSlot: false},
            midiOptions: {
                ignoreUserTargets: true,
                targetUuids: [targetUuid],
                workflowOptions: {targetConfirmation: "never", [managedMovement]: !!movement}
            }
        }, {configure: false});
        if (result && !result.aborted && Number(current.item.system.uses.spent ?? 0) > spent) {
            if (movement) {
                try {
                    await offerIngeniousMovement(source, target, pending, artificer, movement);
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

async function useFlash(candidate, target, workflowId, rollMode) {
    let gm = game.users.activeGM;
    if (!gm?.active || gm.viewedScene !== target.document.parent.id) return;
    let data = {
        sourceUuid: candidate.source.document.uuid,
        targetUuid: target.document.uuid,
        itemId: candidate.item.id,
        bonus: candidate.bonus,
        workflowId, rollMode
    };
    try {
        if (gm.id === game.user.id) return await commitFlash(game.user, data);
        return await requestUser(gm.id, socketAction, data);
    } catch (error) {
        console.warn("Machinations could not complete Flash of Genius", error);
    }
}

function blindSave({roll, saveId, message}) {
    let mode = roll.options.rollMode ?? message?.rollMode;
    if (mode === "blindroll" || message?.data?.blind ||
        foundry.utils.getProperty(message?.data ?? {}, "flags.midi-qol.obscureRoll")) return true;
    let blind = MidiQOL.configSettings().rollSavesBlind ?? [];
    return mode !== "selfroll" && (blind.includes("all") || blind.includes(saveId));
}

async function offerFlash(trigger) {
    let {roll, config, sourceActor, actor} = trigger;
    if (offeredSaves.has(config) || config.midiOptions?.simulate || roll.isSuccess ||
        roll.total >= Number(roll.options.target)) return;
    offeredSaves.add(config);
    let die = roll.terms?.[0];
    let face = die?.results?.find(result => result.active)?.result;
    if (face !== undefined && MidiQOL.checkRule("criticalSaves") &&
        (face <= (die.options?.fumble ?? 1) || face >= (die.options?.critical ?? 20))) return;

    let recipient = sourceActor ?? actor;
    let rollToken = roll.data?.token?.object ?? roll.data?.token;
    let target = rollToken?.actor?.uuid === recipient.uuid && rollToken.document
        ? rollToken : cpr().actorUtils.getFirstToken(recipient);
    let blind = blindSave(trigger);
    let workflowId = config.midiOptions?.workflowId;
    return requestFlash(roll, target, {
        total: roll.total, needed: Number(roll.options.target) - roll.total, workflowId,
        rollMode: blind ? "blindroll" : roll.options.rollMode ?? trigger.message?.rollMode ?? game.settings.get("core", "rollMode"),
        canSeeHidden: game.user.isGM || blind,
        userId: blind ? game.users.activeGM?.id : undefined
    });
}

async function offerAcceptedFlash({workflow, target, result, getSave, mode, rollerId, valid}) {
    if (!enabled()) return;
    let save = await getSave();
    if (!save || !valid()) return;
    let roll = result[0];
    let total = roll.total + save.extra;
    if (total >= save.dc) return;
    let userId = mode === "blindroll" || !save.targetKnown ? game.users.activeGM?.id : rollerId;
    let adjusted = await requestFlash(roll, target, {
        total, needed: save.dc - total, workflowId: workflow.id, userId, valid, rollMode: mode,
        canSeeHidden: !!game.users.get(userId)?.isGM
    });
    if (!adjusted) return;
    result[0] = adjusted;
    let index = workflow.saveResults?.indexOf(roll) ?? -1;
    if (index >= 0) workflow.saveResults[index] = adjusted;
}

async function requestFlash(roll, target, {total, needed, workflowId, userId, canSeeHidden, rollMode, valid: pending = () => true}) {
    let scene = target?.document?.parent;
    let gm = game.users.activeGM;
    if (!scene || !canvas.ready || scene.id !== canvas.scene?.id || !gm?.active || gm.viewedScene !== scene.id) return;
    let recipient = target.actor;
    let valid = () => enabled() && pending() && canvas.scene?.id === scene.id && scene.tokens.has(target.id) &&
        savingThrowPending(workflowId, target);
    let session = promptSession(recipient, valid);
    session.rollMode = rollMode;
    if (userId) session.userId = userId;
    let declined = new Set();
    let feedback = "";

    while (valid()) {
        let candidates = new Map();
        for (let doc of scene.tokens.values()) {
            let source = doc.object;
            if (!source?.actor || declined.has(source.actor.uuid) || candidates.has(source.actor.uuid)) continue;
            let candidate = candidateFor(source, target, canSeeHidden);
            if (candidate?.bonus >= needed) candidates.set(source.actor.uuid, candidate);
        }
        if (!candidates.size) return;
        let list = [...candidates.values()].sort((a, b) => Number(b.self) - Number(a.self));
        let choices = list.map(({source, bonus, self}, index) =>
            [self ? `Use mine (+${bonus})` : `Ask ${source.name} (+${bonus})`, String(index), {image: source.document.texture?.src}]);
        choices.push(["Continue Without a Bonus", "decline"]);
        let cost = list[0].self ? "Using yours spends your Reaction and one use. " : "";
        if (list.some(entry => !entry.self)) cost += "An ally decides whether to spend their Reaction and one use.";
        let content = `<p>Your saving throw totaled <strong>${escape(total)}</strong>. An artificer can <strong>add a bonus</strong> to the roll.</p><p>${cost}${feedback}</p>`;
        let choice = await buttons(session, `${recipient.name} - Saving Throw`, content, choices,
            {reaction: {feature: flashId, stage: list[0].self ? "available" : "request", img: list[0].item.img}});
        let selected = list[choice];
        if (!selected || !valid()) return;
        declined.add(selected.source.actor.uuid);
        let bonusRoll = await new Roll(String(selected.bonus)).evaluate();
        if (await useFlash(selected, target, workflowId, rollMode)) return MidiQOL.addRollTo(roll, bonusRoll);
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
    let {macroUtils} = globalThis.chrisPremades?.utils ?? {};
    let original = macroUtils?.getMacro(flashId, "modern");
    if (!original?.save?.some(entry => entry.pass === "sceneBonus" && typeof entry.macro === "function")) return;
    let save = original.save.map(entry => {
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
    registerAcceptedFlash(offerAcceptedFlash);
});
