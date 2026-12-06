import {castId, freeSetting, identifier, managed, moduleId, saveId} from "./counterspell-data.mjs";

const locks = new Map();
const receipts = new Map();
const handlers = {reserve, spend, release, cast, save, refund, forget};
let socket;

const validSlot = /^(?:pact|spell[1-9])$/;
const slotPath = /^system\.spells\.(?:pact|spell[1-9])\.value$/;
const costLabel = (level, pact, left) => `Level ${level} ${pact ? "Pact Magic" : "spell"} slot (${left} left)`;
export const isCounterspell = item => item?.type === "spell" &&
    item.flags?.["chris-premades"]?.info?.identifier === identifier && item.system.activities.has(castId);

export function castingCosts(item, free = false) {
    if (!isCounterspell(item) || (item.system.method === "spell" && !item.system.prepared)) return [];
    const {uses, method, level} = item.system;
    const innate = ["innate", "atwill"].includes(method);
    if (free) {
        if (innate && uses?.max > 0) return uses.value > 0 ? [{key: "use", level, label: `Cast using one innate use (${uses.value} left)`}] : [];
        return [{key: "free", level, label: "Free Counterspell"}];
    }
    const choices = uses?.max > 0 && uses.value > 0 ? [{key: "use", level, label: `Use the spell's own charge (${uses.value} left)`}] : [];
    if (innate) return uses?.max > 0 ? choices : [{key: "innate", level, label: "Cast without a slot"}];
    for (const [key, slot] of Object.entries(item.actor.system.spells ?? {})) {
        if (!validSlot.test(key) || !(slot.value > 0)) continue;
        const slotLevel = key === "pact" ? Number(slot.level) : Number(key.slice(5));
        if (slotLevel >= level) choices.push({key, level: slotLevel, label: costLabel(slotLevel, key === "pact", slot.value)});
    }
    return choices.sort((a, b) => a.level - b.level);
}

export function consumedSlots(workflow) {
    const card = workflow.chatCard;
    const actorDeltas = (card?.system?.deltas ?? card?.getFlag?.("dnd5e", "use.consumed"))?.actor ?? [];
    return actorDeltas.filter(entry => slotPath.test(entry.keyPath) && Number.isFinite(entry.delta) && entry.delta < 0);
}

export async function refundWorkflowSlots(workflow) {
    const entries = consumedSlots(workflow);
    if (entries.length) await workflow.activity.refund({actor: entries});
}

const currentGM = () => game.users.activeGM;

async function authorized(payload, sender, reactor) {
    const user = game.users.get(sender);
    if (!user || !reactor || typeof payload.id !== "string") return false;
    const initiator = await fromUuid(payload.initiator);
    return initiator?.parent === reactor.parent && (user.isGM || initiator.actor?.testUserPermission(user, "OWNER"));
}

async function reserve(payload, sender) {
    if (currentGM()?.id !== game.user.id || (payload.free && !game.settings.get(moduleId, freeSetting))) return false;
    const reactor = await fromUuid(payload.reactor);
    const combat = await fromUuid(payload.combat);
    const actor = reactor?.actor;
    const item = actor?.items.find(entry => entry.uuid === payload.item);
    if (!combat?.started || combat.round !== payload.round || combat.turn !== payload.turn ||
        !await authorized(payload, sender, reactor) || !actor || locks.has(actor.uuid) || MidiQOL.hasUsedReaction(actor) ||
        MidiQOL.checkIncapacitated(actor, false, false) ||
        !castingCosts(item, payload.free).some(cost => cost.key === payload.cost)) return false;
    locks.set(actor.uuid, {id: payload.id, sender, combat, round: combat.round, turn: combat.turn});
    return true;
}

async function spend(payload, sender) {
    if (currentGM()?.id !== game.user.id) return false;
    const actor = (await fromUuid(payload.reactor))?.actor;
    const lock = actor && locks.get(actor.uuid);
    if (!lock || lock.id !== payload.id || lock.sender !== sender || lock.spending ||
        lock.combat.round !== lock.round || lock.combat.turn !== lock.turn || !lock.combat.started ||
        MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false)) return false;
    lock.spending = true;
    try {
        const used = () => Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0);
        const before = used();
        await MidiQOL.setReactionUsed(actor);
        return used() > before;
    } finally {
        locks.delete(actor.uuid);
    }
}

async function release(payload, sender) {
    const actor = (await fromUuid(payload.reactor))?.actor;
    const lock = actor && locks.get(actor.uuid);
    if (game.user.isGM && lock?.id === payload.id && lock.sender === sender && !lock.spending) locks.delete(actor.uuid);
}

function nativeOptions(target) {
    return {
        targetUuids: [target], ignoreUserTargets: true,
        workflowOptions: {[managed]: true, notReaction: true, noProvokeReaction: true, targetConfirmation: "never"}
    };
}

async function cast(payload, sender) {
    const item = await fromUuid(payload.item);
    const reactor = await fromUuid(payload.reactor);
    const actor = reactor?.actor;
    const cost = castingCosts(item, payload.free).find(entry => entry.key === payload.cost);
    if (!cost || !actor?.isOwner || item.actor?.uuid !== actor.uuid || !await authorized(payload, sender, reactor) ||
        MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false) || receipts.has(payload.id)) return;
    const activity = item.system.activities.get(castId);
    const slot = validSlot.test(cost.key);
    const receipt = {sender, item, activity, reactor: payload.reactor, target: payload.target};
    receipts.set(payload.id, receipt);
    const workflow = await MidiQOL.completeActivityUse(activity, {
        ...(slot ? {spell: {slot: cost.key}} : {}),
        scaling: slot ? cost.level - item.system.level : false,
        consume: {spellSlot: slot, resources: cost.key === "use" ? [0] : false},
        midiOptions: nativeOptions(payload.reactor)
    }, {configure: false});
    const card = workflow?.chatCard;
    receipt.consumed = card?.system?.deltas ?? card?.getFlag?.("dnd5e", "use.consumed");
    if (!workflow || workflow.aborted) return;
    if (slot && !consumedSlots(workflow).some(entry => entry.keyPath === `system.spells.${cost.key}.value`)) return;
    receipt.cast = true;
    return true;
}

async function save(payload, sender) {
    const receipt = receipts.get(payload.id);
    if (!receipt?.cast || receipt.sender !== sender || receipt.saved) return;
    receipt.saved = true;
    const {item, target} = receipt;
    const workflow = await MidiQOL.completeActivityUse(item.system.activities.get(saveId), {
        consume: false, scaling: false, midiOptions: nativeOptions(target)
    }, {configure: false});
    if (!workflow || workflow.aborted) return;
    const hasTarget = entries => [...(entries ?? [])].some(token => (token.document?.uuid ?? token.uuid) === target);
    const failed = hasTarget(workflow.failedSaves);
    const passed = hasTarget(workflow.saves);
    if (failed === passed || !workflow.tokenSaves?.[target]) return;
    return failed ? "failed" : "passed";
}

async function refund(payload, sender) {
    const receipt = receipts.get(payload.id);
    if (receipt?.sender !== sender || !receipt?.consumed) return;
    const {consumed, activity} = receipt;
    const entries = payload.all ? consumed : {actor: (consumed.actor ?? []).filter(entry => slotPath.test(entry.keyPath) && entry.delta < 0)};
    delete receipt.consumed;
    await activity.refund(entries);
}

function forget(payload, sender) {
    if (receipts.get(payload.id)?.sender === sender) receipts.delete(payload.id);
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
    for (const [uuid, lock] of locks) if (lock.sender === user.id && !lock.spending) locks.delete(uuid);
    for (const [id, receipt] of receipts) if (receipt.sender === user.id) receipts.delete(id);
});
