import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {ask, buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let identifier = "lightningCaster";
let moduleId = "motos-meticulous-machinations";
let payment = "mmmImmediateResponse";
let followup = "mmmDualTarget";
let beginnings = new WeakMap();
let completed = new WeakMap();
let beamCasts = new Map();
let beamResults = new WeakMap();
let locks = new Map();
let busy = new Set();
let escape = value => foundry.utils.escapeHTML(String(value));
let featOf = actor => actor?.items?.find(item => item.flags?.["chris-premades"]?.info?.identifier === identifier);
let reaction = activity => (activity?.effectiveActivationType ?? activity?.activation?.type)?.startsWith("reaction");

export function immediateResponse(actor) {
    let feat = featOf(actor);
    return feat?.system.uses.value > 0 ? feat : undefined;
}

function currentTurn(tokenDocument) {
    let combat = game.combat;
    if (tokenDocument && combat?.started && combat.combatant?.token?.uuid === tokenDocument.uuid)
        return combat.uuid + "/" + combat.round + "/" + combat.turn;
}

function genuineCast(workflow) {
    let options = workflow.workflowOptions ?? {};
    return !workflow.aborted && !options[followup] && !options.isTriggered && !options.isOverTime
        && !workflow.activity.isOverTimeFlag && !workflow.activity.midiProperties?.automationOnly
        && !chrisPremades.utils.workflowUtils.isSustainedRoll(workflow);
}

function scalesByBeam(item, activity) {
    let modes = [item.system.scaling?.mode, item.system.scaling, ...Array.from(activity.damage?.parts ?? [], part => part.scaling?.mode)];
    return modes.some(mode => mode === "beam" || mode === "beams") || item.system.identifier === "eldritch-blast"
        || !!item.flags?.["chris-premades"]?.activityIdentifiers?.eldritchBlastBeam;
}

function openBeamCast({workflow}) {
    if (!beginnings.has(workflow)) return;
    let ids = workflow.item.flags?.["chris-premades"]?.activityIdentifiers;
    if (!scalesByBeam(workflow.item, workflow.activity) ||
        workflow.workflowOptions?.["chris-premades"]?.multiWorkflowAttack !== undefined ||
        (ids?.eldritchBlast && workflow.activity.id !== ids.eldritchBlast)) return;
    let level = ids?.eldritchBlastBeam ? chrisPremades.utils.actorUtils.getLevelOrCR(workflow.actor) : workflow.actor.system.cantripLevel(workflow.item);
    let group = {targets: new Set(), indices: new Set(), childId: ids?.eldritchBlastBeam, expected: 1 + Math.floor((level + 1) / 6)};
    let others = beamCasts.get(workflow.item.uuid) ?? new Set();
    if (others.size) {
        group.ambiguous = true;
        for (let cast of others) cast.ambiguous = true;
    }
    others.add(group);
    beamCasts.set(workflow.item.uuid, others);
    beamResults.set(workflow, group);
}

function finishCast(args) {
    let {workflow} = args;
    if (workflow.item?.type !== "spell") return;
    if (workflow.item.system.level > 0) {
        let options = workflow.workflowOptions ?? {};
        if (!workflow.aborted && !options.mmmCounterspellAttempt && !options.isOverTime && !options.isTriggered &&
            !workflow.activity?.isOverTimeFlag && (reaction(workflow.activity) || options.castUsesReaction || options.isReaction))
            completed.set(workflow, args);
        return;
    }
    let groups = beamCasts.get(workflow.item.uuid);
    let index = workflow.workflowOptions?.["chris-premades"]?.multiWorkflowAttack;
    if (Number.isInteger(index)) {
        if (groups?.size === 1) {
            let [group] = groups;
            group.childId ??= workflow.activity.id;
            if (workflow.aborted || group.childId !== workflow.activity.id || index < 0 || index >= group.expected ||
                group.indices.has(index) || workflow.targets.size !== 1) group.ambiguous = true;
            else {
                group.indices.add(index);
                for (let token of workflow.targets) group.targets.add(token);
            }
        }
        return;
    }
    let group = beamResults.get(workflow);
    if (group) {
        groups?.delete(group);
        if (!groups?.size) beamCasts.delete(workflow.item.uuid);
    }
    if (beginnings.has(workflow)) completed.set(workflow, args);
}

function qualifies(workflow, feat) {
    let {item, activity, actor} = workflow;
    if (item.type !== "spell" || item.system.level !== 0 || !genuineCast(workflow)
        || item.system.activation?.type !== "action" || activity.activation?.type !== "action"
        || Number(activity.activation.value ?? 1) !== 1 || Number(item.system.activation.value ?? 1) !== 1
        || workflow.AoO || workflow.itemUsesReaction || workflow.itemUsesBonusAction
        || workflow.workflowOptions?.castUsesReaction || workflow.workflowOptions?.castUsesBonusAction
        || workflow.workflowOptions?.isReaction || !actor.items.has(item.id)) return false;
    let {affects, template} = activity.target;
    let key = item.system.identifier;
    if (template?.type || item.system.target?.template?.type || item.system.range?.units === "self"
        || !["ft", "m", "mi", "km", "touch"].includes(activity.range?.units)
        || ["acid-splash", "green-flame-blade", "word-of-radiance", "guidance", "resistance"].includes(key)) return false;
    let beams = beamResults.get(workflow);
    if (beams) {
        if (beams.ambiguous || !(beams.expected >= 1)) return false;
        if (beams.childId && (beams.indices.size !== beams.expected || beams.targets.size !== 1)) return false;
        if (beams.expected > 1 && (!beams.childId || chrisPremades.utils.itemUtils.getConfig(feat, "allowSameTargetBeams") !== true)) return false;
    }
    if (affects.special && key !== "spare-the-dying") return false;
    if (key === "chill-touch" && !affects.count && affects.type === "any" && activity.hasAttack) return true;
    if (beams?.childId && ["creature", "creatureOrObject"].includes(affects.type)) return true;
    return Number(affects.count) === 1 && ["creature", "enemy", "creatureOrObject"].includes(affects.type);
}

function creature(token) {
    return ["character", "npc"].includes(token?.actor?.type);
}

async function distanceTo(workflow, target, original) {
    let {token, activity, item} = workflow;
    if (!creature(target) || canvas.tokens.get(target.id) !== target || target.actor.uuid === original.actor.uuid || target.actor.uuid === token.actor.uuid
        || target.document.parent !== token.document.parent || !target.visible || target.document.hidden
        || target.document.disposition * token.document.disposition !== -1 || target.actor.statuses.has("dead")
        || !MidiQOL.isTargetable(target)) return;
    let key = item.system.identifier;
    if (key === "spare-the-dying" && (target.actor.system.attributes.hp.value !== 0
        || (item.system.source.rules === "2014" && ["undead", "construct"].includes(target.actor.system.details.type?.value)))) return;
    if (key === "vicious-mockery" && item.system.source.rules === "2014" && target.actor.statuses.has("deafened")) return;
    let distance = MidiQOL.getDistance(token, target, {wallsBlock: true, includeCover: true});
    let result = MidiQOL.checkActivityRange(activity, token, [target], false);
    if (distance < 0 || result.result !== "normal" || (result.attackingToken && result.attackingToken !== token)) return;
    if (!(result.range >= distance)) return;
    let wording = item.system.description?.value ?? "";
    if ((/you can see(?! or hear)/i.test(wording) || key === "sacred-flame") && !MidiQOL.canSee(token, target)) return;
    if (activity.useCondition && !await MidiQOL.evalCondition(activity.useCondition,
        MidiQOL.createConditionData({workflow, target}), {async: true, errorReturn: false})) return;
    return distance;
}

function available(feat, workflow, turn) {
    return turn && currentTurn(workflow.token?.document) === turn && feat.flags[moduleId]?.dualTargetTurn !== turn && !workflow.aborted && feat.actor === workflow.actor
        && feat.actor.items.has(feat.id) && chrisPremades.utils.itemUtils.getConfig(feat, "promptDualTarget") !== false
        && !MidiQOL.hasUsedBonusAction(feat.actor) && !MidiQOL.checkIncapacitated(feat.actor, false, false);
}

async function dualTarget({trigger: {entity: feat}, workflow}) {
    let turn = beginnings.get(workflow);
    beginnings.delete(workflow);
    let beams = beamResults.get(workflow);
    let targets = beams?.childId ? beams.targets : workflow.targets;
    if (!available(feat, workflow, turn) || !qualifies(workflow, feat) || targets.size !== 1) return;
    let [original] = targets;
    if (!creature(original)) return;
    let candidates = new Map();
    let hideNames = chrisPremades.utils.genericUtils.getCPRSetting("hideNames");
    for (let token of canvas.tokens.placeables) {
        let distance = await distanceTo(workflow, token, original);
        if (distance === undefined) continue;
        let name = hideNames ? "Target " + (candidates.size + 1) : token.name;
        candidates.set(token.id, {token, row: {name: token.id, label: escape(name) + " · " + distance + " " + canvas.scene.grid.units,
            options: {image: token.document.texture.src, isChecked: false}}});
    }
    if (!candidates.size) return;
    let valid = () => available(feat, workflow, turn) && qualifies(workflow, feat) && targets.size === 1 && targets.has(original);
    let session = promptSession(feat.actor, valid);
    session.userId = game.user.id;
    let answer = await ask(session, {title: "Lightning Caster · Dual Target", presentation: identifier,
        content: "<p>Use your Bonus Action to target another creature with <strong>" + escape(workflow.item.name) + "</strong>?</p>",
        inputs: [["radio", Array.from(candidates.values(), entry => entry.row), {radioName: "target", displayAsRows: true}]],
        requiredRadio: {name: "target", buttons: ["true"]}, buttons: "yesNo"}, {notice: true});
    let target = candidates.get(answer?.target)?.token;
    if (!answer?.buttons || !target || !valid() || canvas.tokens.get(target.id) !== target ||
        await distanceTo(workflow, target, original) === undefined || busy.has(feat.actor.uuid)) return;
    let activity = feat.actor.items.get(workflow.item.id)?.system.activities.get(beamResults.get(workflow)?.childId ?? workflow.activity.id);
    if (!activity) return;
    let concentration = workflow.chatCard?.getFlag("dnd5e", "use.concentrationId");
    if (concentration && !feat.actor.effects.has(concentration)) return;
    let reservation = {uuid: feat.uuid, ticket: foundry.utils.randomID(), turn};
    busy.add(feat.actor.uuid);
    try {
        if (!await reserve(reservation)) return;
        if (await distanceTo(workflow, target, original) === undefined || !valid()) return;
        let prefix = "system.activities." + activity.id;
        let repeat = activity.item.clone({[prefix + ".activation.override"]: true, [prefix + ".activation.type"]: "special",
            [prefix + ".midiProperties.automationOnly"]: true, [prefix + ".consumption.spellSlot"]: false}, {keepId: true});
        let result = await MidiQOL.completeActivityUse(repeat.system.activities.get(activity.id), {consume: false, concentration: {begin: false, end: false},
            midiOptions: {targetUuids: [target.document.uuid], ignoreUserTargets: true, configureDialog: false,
                workflowOptions: {[followup]: true, castUsesBonusAction: true, targetConfirmation: "never"}}},
        {configure: false}, concentration ? {data: {flags: {dnd5e: {use: {concentrationId: concentration}}}}} : {});
        if (result?.itemUseComplete && !MidiQOL.hasUsedBonusAction(feat.actor) &&
            !["all", "displayOnly", feat.actor.type].includes(MidiQOL.configSettings().enforceBonusActions))
            await feat.setFlag(moduleId, "dualTargetTurn", turn);
    } finally {
        busy.delete(feat.actor.uuid);
        await reserve(reservation, true);
    }
}

function start({trigger: {entity: feat}, activity, config}) {
    let workflow = config.workflow;
    let options = config.midiOptions?.workflowOptions ?? {};
    if (!workflow || workflow.actor !== feat.actor) return;
    if (!game.user.isGM && workflow.actor.isOwner && activity.item.type === "spell" && activity.item.system.level === 0
        && !options[followup] && !config.midiOptions.isTriggered && !config.midiOptions.isReaction &&
        options["chris-premades"]?.multiWorkflowAttack === undefined && config.midiOptions["chris-premades"]?.multiWorkflowAttack === undefined) {
        let turn = currentTurn(workflow.token?.document);
        if (available(feat, workflow, turn)) beginnings.set(workflow, turn);
    }
}

async function claim(sender, {uuid, ticket, release, turn}) {
    if (game.users.activeGM && !game.user.isActiveGM) return false;
    let feat = await fromUuid(uuid);
    if (!feat?.actor || !(sender.isGM || feat.actor.testUserPermission(sender, "OWNER"))) return false;
    let key = uuid + (turn ? ".bonus" : ".response");
    let held = locks.get(key);
    if (release) {
        if (held?.sender === sender.id && held.ticket === ticket) locks.delete(key);
        return true;
    }
    if (held?.until > Date.now() || featOf(feat.actor)?.id !== feat.id) return false;
    if (turn) {
        let token = game.combat?.combatant?.token;
        if (!token || token.actor?.uuid !== feat.actor.uuid || turn !== currentTurn(token) ||
            feat.flags[moduleId]?.dualTargetTurn === turn || MidiQOL.hasUsedBonusAction(feat.actor)) return false;
    } else if (!immediateResponse(feat.actor)) return false;
    locks.set(key, {ticket, sender: sender.id, until: Date.now() + 120000});
    return true;
}

registerRequest(payment, claim);

function reserve(reservation, release = false) {
    let gm = game.users.activeGM;
    let data = {...reservation, release};
    return gm ? requestUser(gm.id, payment, data) : claim(game.user, data);
}

let reviewed = new WeakSet();

export function responseAfterCast(activity, card) {
    if (card?.id) card = game.messages.get(card.id);
    if (!card || reviewed.has(card) || activity?.item?.type !== "spell" || !(activity.item.system.level > 0)) return;
    let actor = activity.item.actor;
    let feat = immediateResponse(actor);
    if (!feat) return;
    let consumption = () => card.getFlag?.("dnd5e", "use.consumed") ?? card.system?.deltas;
    let slots = () => consumption()?.actor?.filter(entry => /^system\.spells\.(spell[1-9]|pact)\.value$/.test(entry.keyPath) && entry.delta < 0) ?? [];
    let [entry, extra] = slots();
    if (!entry || extra || entry.delta !== -1) return;
    let key = entry.keyPath.split(".")[2];
    let canRefund = () => {
        let slot = actor.system.spells?.[key];
        let current = slots();
        return (!card.id || game.messages.get(card.id) === card) && current.length === 1 && current[0].keyPath === entry.keyPath &&
            current[0].delta === -1 && slot?.value >= 0 && slot.value < slot.max;
    };
    let valid = () => immediateResponse(actor) === feat && canRefund();
    if (!valid()) return;
    reviewed.add(card);
    let reservation = {uuid: feat.uuid, ticket: foundry.utils.randomID()};
    async function restore() {
        if (!await reserve(reservation)) return;
        try {
            if (!valid()) return;
            let label = key === "pact" ? "Pact Magic" : "level " + key.slice(5);
            if (chrisPremades.utils.itemUtils.getConfig(feat, "promptImmediateResponse") === true) {
                let choice = await buttons(promptSession(actor, valid), "Lightning Caster · Immediate Response",
                    "<p>Refund the " + label + " slot spent on <strong>" + escape(activity.item.name) +
                    "</strong>? Immediate Response recharges after a Long Rest.</p>",
                    [["Refund slot", "refund"], ["Save for later", "keep"]], {presentation: identifier, notice: true});
                if (choice !== "refund" || !valid()) return;
            }
            let spent = feat.system.uses.spent;
            if (!await feat.update({"system.uses.spent": spent + 1})) return;
            if (!canRefund()) {
                await feat.update({"system.uses.spent": spent});
                return;
            }
            try {
                await activity.refund({actor: [entry]});
            } catch (error) {
                await feat.update({"system.uses.spent": spent});
                throw error;
            }
            if (card.getFlag?.("dnd5e", "use.consumed")) {
                let path = "flags.dnd5e.use.consumed";
                await card.update({
                    [path + ".actor"]: consumption().actor.filter(delta => delta.keyPath !== entry.keyPath),
                    [path + ".item." + feat.id]: [{keyPath: "system.uses.spent", delta: 1}]
                });
            }
        } finally {
            await reserve(reservation, true);
        }
    }
    return restore().catch(error => {
        console.error("Lightning Caster could not finish Immediate Response", error);
        ui.notifications.warn("Check the spell slot, chat card and Immediate Response use for " + actor.name + ".");
    });
}

Hooks.on("midi-qol.ReactionFilter", (activities, options, type, references) => {
    let index = activities.findIndex(activity => activity?.id === "utilityImmRefNe1" &&
        activity.item.flags?.["chris-premades"]?.info?.identifier === identifier);
    if (index < 0) return;
    let [proxy] = activities.splice(index, 1);
    let reference = references.indexOf(proxy.uuid);
    if (reference >= 0) references.splice(reference, 1);
});

Hooks.on("midi-qol.postCleanup", workflow => {
    let args = completed.get(workflow);
    if (!args) return;
    completed.delete(workflow);
    if (workflow.aborted) return;
    if (workflow.item.system.level > 0) {
        let {activity, chatCard} = workflow;
        setTimeout(() => responseAfterCast(activity, chatCard), 0);
        return;
    }
    setTimeout(() => dualTarget(args).catch(error => {
        console.error("Lightning Caster could not resolve Dual Target", error);
        ui.notifications.warn("Lightning Caster could not finish Dual Target.");
    }), 0);
});

registerItemMacros({identifier, name: "Lightning Caster", version: "1.1", midi: {
    actor: [{pass: "preTargeting", priority: 90, macro: start}, {pass: "rollFinished", priority: 1, macro: openBeamCast},
        {pass: "rollFinished", priority: 95, macro: finishCast}],
    item: [{pass: "preTargeting", priority: 5, macro: () => true}]
}});
