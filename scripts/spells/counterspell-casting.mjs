import {castId, freeSetting, identifier, managed, moduleId, saveId} from "./counterspell-data.mjs?mmm=4f20b322f76d35425579";
import {responseAfterCast} from "../feats/lightning-caster.mjs?mmm=4f20b322f76d35425579";

let locks = new Map();
let receipts = new Map();
let handlers = {reserve, spend, release, cast, save, refund, forget};
let socket;

let validSlot = /^(?:pact|spell[1-9])$/;
let slotPath = /^system\.spells\.(?:pact|spell[1-9])\.value$/;
let costLabel = (level, pact, left) => `Level ${level} ${pact ? "Pact Magic" : "spell"} slot\n${left} remaining`;
export let isCounterspell = item => item?.type === "spell" &&
    item.flags?.["chris-premades"]?.info?.identifier === identifier && item.system.activities.has(castId);

function linkedCosts(item) {
    let linked = item.system.linkedActivity;
    if (linked?.type !== "cast" || !linked.canUse || linked.item.actor !== item.actor) return [];
    let source = linked.item;
    if (source.system.quantity === 0 || ("equipped" in source.system &&
        !chrisPremades.utils.itemUtils.getEquipmentState(source))) return [];
    let targets = linked.consumption.targets;
    if (targets.length !== 1) return [];
    let [target] = targets;
    let activityUses = target.type === "activityUses";
    if (!activityUses && (target.type !== "itemUses" || (target.target && target.target !== source.id))) return [];
    let uses = activityUses ? linked.uses : source.system.uses;
    let amount = Number(target.value);
    if (!Number.isSafeInteger(amount) || amount < 1 || !(uses?.value >= amount)) return [];
    return [{
        key: `linked:${linked.relativeUUID}:${target.type}:${amount}`, level: item.system.level,
        label: `${source.name}\nSpend ${amount} charge${amount === 1 ? "" : "s"} · ${uses.value} remaining`,
        cause: {activity: linked.relativeUUID, resources: true},
        charge: {id: source.id, path: activityUses ? `system.activities.${linked.id}.uses.spent` : "system.uses.spent", amount}
    }];
}

export function castingCosts(item, free = false) {
    if (!isCounterspell(item)) return [];
    if (item.flags.dnd5e?.cachedFor) return linkedCosts(item);
    if (item.system.method === "spell" && !item.system.prepared) return [];
    let {uses, method, level} = item.system;
    let innate = ["innate", "atwill"].includes(method);
    if (free) {
        if (innate && uses?.max > 0) return uses.value > 0 ? [{key: "use", level, label: `Cast using one innate use (${uses.value} left)`}] : [];
        return [{key: "free", level, label: "Free Counterspell"}];
    }
    let choices = uses?.max > 0 && uses.value > 0 ? [{key: "use", level, label: `Use the spell's own charge (${uses.value} left)`}] : [];
    if (innate) return uses?.max > 0 ? choices : [{key: "innate", level, label: "Cast without a slot"}];
    for (let [key, slot] of Object.entries(item.actor.system.spells ?? {})) {
        if (!validSlot.test(key) || !(slot.value > 0)) continue;
        let slotLevel = key === "pact" ? Number(slot.level) : Number(key.slice(5));
        if (slotLevel >= level) choices.push({key, level: slotLevel, label: costLabel(slotLevel, key === "pact", slot.value)});
    }
    return choices.sort((a, b) => a.level - b.level);
}

export function consumedSlots(workflow) {
    let card = workflow.chatCard;
    let actorDeltas = (card?.system?.deltas ?? card?.getFlag?.("dnd5e", "use.consumed"))?.actor ?? [];
    return actorDeltas.filter(entry => slotPath.test(entry.keyPath) && Number.isFinite(entry.delta) && entry.delta < 0);
}

export async function refundWorkflowSlots(workflow) {
    let entries = consumedSlots(workflow);
    if (entries.length) await workflow.activity.refund({actor: entries});
}

let currentGM = () => game.users.activeGM;

async function authorized(payload, sender, reactor) {
    let user = game.users.get(sender);
    if (!user || !reactor || typeof payload.id !== "string") return false;
    let initiator = await fromUuid(payload.initiator);
    return initiator?.parent === reactor.parent && (user.isGM || initiator.actor?.testUserPermission(user, "OWNER"));
}

async function reserve(payload, sender) {
    if (currentGM()?.id !== game.user.id || (payload.free && !game.settings.get(moduleId, freeSetting))) return false;
    let reactor = await fromUuid(payload.reactor);
    let combat = await fromUuid(payload.combat);
    let actor = reactor?.actor;
    let item = actor?.items.find(entry => entry.uuid === payload.item);
    if (!combat?.started || combat.round !== payload.round || combat.turn !== payload.turn ||
        !await authorized(payload, sender, reactor) || !actor || locks.has(actor.uuid) || MidiQOL.hasUsedReaction(actor) ||
        MidiQOL.checkIncapacitated(actor, false, false) ||
        !castingCosts(item, payload.free).some(cost => cost.key === payload.cost)) return false;
    let lock = {id: payload.id, sender, combat, round: combat.round, turn: combat.turn};
    locks.set(actor.uuid, lock);
    let wyrd = game.modules.get(moduleId)?.api?.pawnOfTheWyrd;
    if (!payload.free && wyrd && (await wyrd.interrupt(actor, item.name, reactor.object) ||
        locks.get(actor.uuid) !== lock || combat.round !== payload.round || combat.turn !== payload.turn ||
        !combat.started || MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false))) {
        if (locks.get(actor.uuid) === lock) locks.delete(actor.uuid);
        return false;
    }
    return true;
}

async function spend(payload, sender) {
    if (currentGM()?.id !== game.user.id) return false;
    let actor = (await fromUuid(payload.reactor))?.actor;
    let lock = actor && locks.get(actor.uuid);
    if (!lock || lock.id !== payload.id || lock.sender !== sender || lock.spending ||
        lock.combat.round !== lock.round || lock.combat.turn !== lock.turn || !lock.combat.started ||
        MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false)) return false;
    lock.spending = true;
    try {
        let used = () => Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0);
        let before = used();
        await MidiQOL.setReactionUsed(actor);
        return used() > before;
    } finally {
        locks.delete(actor.uuid);
    }
}

async function release(payload, sender) {
    let actor = (await fromUuid(payload.reactor))?.actor;
    let lock = actor && locks.get(actor.uuid);
    if (game.user.isGM && lock?.id === payload.id && lock.sender === sender && !lock.spending) locks.delete(actor.uuid);
}

function nativeOptions(target) {
    return {
        targetUuids: [target], ignoreUserTargets: true,
        workflowOptions: {[managed]: true, notReaction: true, noProvokeReaction: true, targetConfirmation: "never"}
    };
}

async function cast(payload, sender) {
    let item = await fromUuid(payload.item);
    let reactor = await fromUuid(payload.reactor);
    let actor = reactor?.actor;
    let cost = castingCosts(item, payload.free).find(entry => entry.key === payload.cost);
    if (!cost || !actor?.isOwner || item.actor?.uuid !== actor.uuid || !await authorized(payload, sender, reactor) ||
        MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false) || receipts.has(payload.id)) return;
    let activity = item.system.activities.get(castId);
    let slot = validSlot.test(cost.key);
    let receipt = {sender, item, activity, reactor: payload.reactor, target: payload.target};
    let options = nativeOptions(payload.reactor);
    receipts.set(payload.id, receipt);
    let workflow = await MidiQOL.completeActivityUse(activity, {
        ...(slot ? {spell: {slot: cost.key}} : {}),
        ...(cost.cause ? {cause: cost.cause} : {}),
        scaling: slot ? cost.level - item.system.level : false,
        consume: {spellSlot: slot, resources: cost.key === "use" ? [0] : false},
        midiOptions: options
    }, {configure: false});
    let card = workflow?.chatCard;
    receipt.consumed = card?.system?.deltas ?? card?.getFlag?.("dnd5e", "use.consumed");
    if (!workflow || workflow.aborted) return;
    if (slot && !consumedSlots(workflow).some(entry => entry.keyPath === `system.spells.${cost.key}.value`)) return;
    let charge = cost.key === "use" ? {id: item.id, path: "system.uses.spent", amount: 1} : cost.charge;
    if (charge && (!receipt.consumed?.item?.[charge.id]?.some(entry =>
        entry.keyPath === charge.path && entry.delta === charge.amount) || consumedSlots(workflow).length)) return;
    receipt.cast = true;
    if (slot) receipt.slotCard = card;
    if (workflow.workflowOptions?.mmmSubtleSpell) receipt.item = workflow.item;
    if (cost.cause || workflow.workflowOptions?.mmmSubtleSpell) {
        if (!["vocal", "somatic", "material"].some(key => receipt.item.system.properties.has(key))) return "concealed";
    }
    return true;
}

async function save(payload, sender) {
    let receipt = receipts.get(payload.id);
    if (!receipt?.cast || receipt.sender !== sender || receipt.saved) return;
    receipt.saved = true;
    let {item, target} = receipt;
    let workflow = await MidiQOL.completeActivityUse(item.system.activities.get(saveId), {
        consume: false, scaling: false, midiOptions: nativeOptions(target)
    }, {configure: false});
    if (!workflow || workflow.aborted) return;
    let hasTarget = entries => [...(entries ?? [])].some(token => (token.document?.uuid ?? token.uuid) === target);
    let failed = hasTarget(workflow.failedSaves);
    let passed = hasTarget(workflow.saves);
    if (failed === passed || !workflow.tokenSaves?.[target]) return;
    return failed ? "failed" : "passed";
}

async function refund(payload, sender) {
    let receipt = receipts.get(payload.id);
    if (receipt?.sender !== sender || !receipt?.consumed) return;
    let {consumed, activity} = receipt;
    let entries = payload.all ? consumed : {actor: (consumed.actor ?? []).filter(entry => slotPath.test(entry.keyPath) && entry.delta < 0)};
    delete receipt.consumed;
    await activity.refund(entries);
}

function forget(payload, sender) {
    let receipt = receipts.get(payload.id);
    if (!receipt || receipt.sender !== sender) return;
    receipts.delete(payload.id);
    if (receipt.slotCard && receipt.consumed) responseAfterCast(receipt.activity, receipt.slotCard);
}

export function callCounterspell(user, action, payload) {
    if (!user?.active) return;
    if (user.id === game.user.id) return handlers[action](payload, game.user.id);
    return socket?.executeAsUser("machinationsCounterspell", user.id, action, payload);
}

Hooks.once("socketlib.ready", () => {
    socket = globalThis.socketlib?.registerModule(moduleId);
    socket?.register("machinationsCounterspell", function (action, payload) {
        if (Object.hasOwn(handlers, action)) return handlers[action](payload, this.socketdata?.userId);
    });
});
Hooks.on("userConnected", (user, connected) => {
    if (connected) return;
    for (let [uuid, lock] of locks) if (lock.sender === user.id && !lock.spending) locks.delete(uuid);
    for (let [id, receipt] of receipts) if (receipt.sender === user.id) receipts.delete(id);
});
