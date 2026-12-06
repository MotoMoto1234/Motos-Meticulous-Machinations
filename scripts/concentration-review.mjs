import {buttons} from "./prompts.mjs";

const moduleId = "motos-meticulous-machinations";
const setting = "reviewConcentration";
const socketAction = "reviewMachinationsConcentration";
const saveChecks = new WeakMap();
const pending = new Set();
let listeners = [];
let socket;

function canReview(reason) {
    if (!game.settings.get(moduleId, setting)) return false;
    const midi = globalThis.MidiQOL?.configSettings();
    if (midi?.doConcentrationCheck !== "item" ||
        game.settings.get("dnd5e", "disableConcentration")) return false;
    if (reason === "save") return !midi.removeConcentration && midi.autoCheckSaves !== "none";
    return reason === "condition" && !midi.concentrationIncapacitatedConditionCheck;
}

function concentrationEffects(actor) {
    return [...(actor?.concentration?.effects ?? [])].filter(effect => effect.active);
}

function incapacitated(actor) {
    return MidiQOL.incapacitatedConditions.some(status =>
        actor.statuses.has(status) && !actor.system.traits?.ci?.value?.has(status));
}

function containsIncapacitatingStatus(statuses) {
    return statuses && [...statuses].some(status => MidiQOL.incapacitatedConditions.includes(status));
}

function effectActor(effect) {
    return effect.parent?.documentName === "Actor" ? effect.parent : effect.parent?.actor;
}

function rememberItemStatuses(item, options) {
    if (item.effects.some(effect => effect.transfer && containsIncapacitatingStatus(effect.statuses))) {
        rememberConditionState(item.actor, options);
    }
}

function rememberConditionState(actor, options) {
    if (!actor || options.noConcentrationCheck || !canReview("condition") || incapacitated(actor)) return;
    const effects = concentrationEffects(actor);
    if (effects.length) (options.mmmConcentrationReview ??= {})[actor.uuid] = effects.map(effect => effect.uuid);
}

function checkConditionState(actor, options) {
    if (!game.users.activeGM?.isSelf || !actor) return;
    const previous = options.mmmConcentrationReview?.[actor.uuid];
    if (!previous) return;
    delete options.mmmConcentrationReview[actor.uuid];
    // For transferred effects the owning actor can prepare after the Item hook.
    queueMicrotask(() => {
        if (canReview("condition") && incapacitated(actor)) {
            receiveReview(actor.uuid, previous, "condition");
        }
    });
}

function rememberSave(workflow) {
    if (!workflow.item?.flags?.["midi-qol"]?.isConcentrationCheck || !canReview("save")) return;
    const effects = concentrationEffects(workflow.actor);
    if (effects.length) saveChecks.set(workflow, {actorUuid: workflow.actor.uuid, uuids: effects.map(effect => effect.uuid)});
}

function checkSave(workflow) {
    const check = saveChecks.get(workflow);
    if (!check) return;
    saveChecks.delete(workflow);
    if (workflow.aborted || !canReview("save")) return;
    const failed = workflow.saveDisplayData?.find(({target}) =>
        target?.actor?.uuid === check.actorUuid && workflow.failedSaves?.has(target));
    if (!failed) return;
    const total = Number.parseFloat(failed.rollTotal);
    const dc = workflow.saveDC;
    const args = [check.actorUuid, check.uuids, "save", {
        total: Number.isFinite(total) ? total : null,
        dc: Number.isFinite(dc) ? dc : null
    }];
    const gm = game.users.activeGM;
    if (gm?.isSelf) receiveReview(...args);
    else if (gm && socket) socket.executeAsUser(socketAction, gm.id, ...args).catch(reportError);
}

function reportError(error) {
    console.warn("Machinations could not review concentration", error);
}

function receiveReview(actorUuid, uuids, reason, roll) {
    if (!game.users.activeGM?.isSelf || !canReview(reason) || !Array.isArray(uuids)) return;
    void review(actorUuid, new Set(uuids), reason, roll).catch(reportError);
}

async function review(actorUuid, uuids, reason, roll) {
    const actor = await fromUuid(actorUuid);
    if (!actor || !canReview(reason) || (reason === "condition" && !incapacitated(actor))) return;
    const effects = concentrationEffects(actor).filter(effect => uuids.has(effect.uuid) && !pending.has(effect.uuid));
    if (!effects.length) return;
    const reviewed = new Set(effects.map(effect => effect.uuid));
    const current = () => concentrationEffects(actor).filter(effect => reviewed.has(effect.uuid));
    const valid = () => game.users.activeGM?.isSelf && canReview(reason) && current().length > 0;
    const escape = foundry.utils.escapeHTML;
    const spells = effects.map(effect => escape(effect.getFlag("dnd5e", "item")?.name ?? effect.name));
    const result = Number.isFinite(roll?.total) && Number.isFinite(roll?.dc) ? ` (${roll.total} vs. DC ${roll.dc})` : "";
    const event = reason === "save" ? `failed a Concentration save${result}` : "gained an incapacitating condition";
    const content = `<section style="padding:14px 16px;border:1px solid #a9a2eb;border-radius:10px;background:linear-gradient(135deg,#252045,#182d3c);color:#f1efff;overflow-wrap:anywhere">
        <p><strong>${escape(actor.name)}</strong> ${event} while concentrating on <strong>${spells.join(", ")}</strong>.</p>
        <p>End the listed Concentration effects or let them continue.</p>
    </section>`;

    for (const uuid of reviewed) pending.add(uuid);
    try {
        const choice = await buttons({userId: game.user.id, actorName: actor.name, valid},
            "GM Concentration Review", content, [
                ["End Concentration", "end"],
                ["Keep Concentrating", "keep"]
            ], {notice: true});
        if (choice !== "end" || !valid()) return;
        for (const effect of current()) await actor.endConcentration(effect.id);
    } finally {
        for (const uuid of reviewed) pending.delete(uuid);
    }
}

function configure() {
    for (const [event, id] of listeners) Hooks.off(event, id);
    listeners = [];
    if (!game.settings.get(moduleId, setting)) return;
    const listen = (event, handler) => listeners.push([event, Hooks.on(event, handler)]);
    if (canReview("save")) {
        listen("midi-qol.preCheckSaves", rememberSave);
        listen("midi-qol.RollComplete", checkSave);
    }
    if (canReview("condition")) {
        listen("preCreateActiveEffect", (effect, _data, options) => {
            if (!effect.disabled && containsIncapacitatingStatus(effect.statuses)) rememberConditionState(effectActor(effect), options);
        });
        listen("preUpdateActiveEffect", (effect, change, options) => {
            if (("statuses" in change || "disabled" in change || "transfer" in change) &&
                containsIncapacitatingStatus(change.statuses ?? effect.statuses)) {
                rememberConditionState(effectActor(effect), options);
            }
        });
        listen("createActiveEffect", (effect, options) => checkConditionState(effectActor(effect), options));
        listen("updateActiveEffect", (effect, _change, options) => checkConditionState(effectActor(effect), options));
        listen("preCreateItem", (item, _data, options) => rememberItemStatuses(item, options));
        listen("preUpdateItem", (item, _change, options) => rememberItemStatuses(item, options));
        listen("createItem", (item, options) => checkConditionState(item.actor, options));
        listen("updateItem", (item, _change, options) => checkConditionState(item.actor, options));
    }
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "Review Concentration Loss",
        hint: "Ask the active GM whether to end Concentration after a failed save or an incapacitating condition. Requires Roll Concentration Item and replaces only the corresponding automatic removal options that are off in Midi-QOL.",
        scope: "world", config: true, type: Boolean, default: false,
        onChange: () => { if (game.ready) configure(); }
    });
});

Hooks.once("socketlib.ready", () => {
    socket = globalThis.socketlib?.registerModule(moduleId);
    socket?.register(socketAction, receiveReview);
});

Hooks.once("ready", () => {
    configure();
    Hooks.on("midi-qol.ConfigSettingsChanged", configure);
});
