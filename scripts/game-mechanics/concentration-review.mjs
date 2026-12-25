import {buttons} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {notifyUser, registerNotice} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let setting = "reviewConcentration";
let notice = "reviewConcentrationSave";
let saveChecks = new WeakMap();
let reviews = new Map();
let listeners = [];

function reviewModes() {
    if (!game.settings.get(moduleId, setting) || game.settings.get("dnd5e", "disableConcentration")) return {};
    let midi = globalThis.MidiQOL?.configSettings();
    if (midi?.doConcentrationCheck !== "item") return {};
    return {
        save: !midi.removeConcentration && midi.autoCheckSaves !== "none",
        condition: !midi.concentrationIncapacitatedConditionCheck
    };
}

function concentrationEffects(actor) {
    return [...(actor?.concentration?.effects ?? [])].filter(effect => effect.active);
}

function incapacitatingStatuses(actor) {
    return MidiQOL.incapacitatedConditions.filter(status =>
        actor.statuses.has(status) && !actor.system.traits?.ci?.value?.has(status));
}

function canIncapacitate(statuses) {
    for (let status of statuses ?? []) if (MidiQOL.incapacitatedConditions.includes(status)) return true;
    return false;
}

function effectActor(effect) {
    return effect.parent?.documentName === "Actor" ? effect.parent : effect.parent?.actor;
}

function rememberEffect(effect, change, options) {
    if (options.noConcentrationCheck || (change.disabled ?? effect.disabled)) return;
    if (effect.parent?.documentName === "Item" && !(change.transfer ?? effect.transfer)) return;
    if (canIncapacitate(change.statuses ?? effect.statuses)) rememberConditionState(effectActor(effect), options);
}

function rememberItem(item, effects, options) {
    if (options.noConcentrationCheck || !item.actor) return;
    if ((effects ?? item.effects).some(effect => effect.transfer && !effect.disabled && canIncapacitate(effect.statuses)))
        rememberConditionState(item.actor, options);
}

function beforeItemUpdate(item, change, options) {
    let system = change.system;
    if (!change.effects && system?.equipped === undefined && system?.attuned === undefined &&
        system?.attunement === undefined && system?.type?.value === undefined) return;
    rememberItem(item, change.effects, options);
}

function rememberConditionState(actor, options) {
    if (!actor || options.mmmConcentrationReview?.[actor.uuid] || incapacitatingStatuses(actor).length) return;
    let effects = concentrationEffects(actor);
    if (effects.length) (options.mmmConcentrationReview ??= {})[actor.uuid] = effects.map(effect => effect.uuid);
}

function afterChange(doc, options) {
    if (!options.mmmConcentrationReview || options.noConcentrationCheck || !game.users.activeGM?.isSelf) return;
    let actor = doc.documentName === "Item" ? doc.actor : effectActor(doc);
    let uuids = options.mmmConcentrationReview[actor?.uuid];
    if (!uuids) return;
    delete options.mmmConcentrationReview[actor.uuid];
    // A transferred effect can finish preparing its actor after the item hook.
    queueMicrotask(() => {
        let statuses = incapacitatingStatuses(actor);
        if (statuses.length) enqueue(actor, {reason: "condition", uuids, statuses});
    });
}

function rememberSave(workflow) {
    if (!workflow.item?.flags?.["midi-qol"]?.isConcentrationCheck) return;
    let effects = concentrationEffects(workflow.actor);
    if (effects.length) saveChecks.set(workflow, effects.map(effect => effect.uuid));
}

function checkSave(workflow) {
    let uuids = saveChecks.get(workflow);
    if (!uuids) return;
    saveChecks.delete(workflow);
    let gm = game.users.activeGM;
    if (workflow.aborted || !gm || !reviewModes().save) return;
    let actor = workflow.actor;
    let failed = workflow.saveDisplayData?.find(({target}) =>
        target?.actor?.uuid === actor.uuid && workflow.failedSaves?.has(target));
    if (!failed) return;
    let roll = {total: Number.parseFloat(failed.rollTotal), dc: workflow.saveDC};
    if (gm.isSelf) return enqueue(actor, {reason: "save", uuids, roll});
    try {
        notifyUser(gm.id, notice, {actorUuid: actor.uuid, uuids, roll, id: foundry.utils.randomID()});
    } catch (error) {
        reportError(error);
    }
}

function reportError(error) {
    console.warn("Machinations could not review concentration", error);
}

registerNotice(notice, (sender, data) => {
    if (!game.users.activeGM?.isSelf || !reviewModes().save || typeof data?.actorUuid !== "string" ||
        typeof data.id !== "string" || !Array.isArray(data.uuids)) return;
    let actor = fromUuidSync(data.actorUuid);
    if (actor?.documentName !== "Actor" || !actor.testUserPermission(sender, "OWNER")) return;
    enqueue(actor, {reason: "save", uuids: data.uuids, roll: data.roll, id: data.id});
});

function enqueue(actor, request) {
    let queue = reviews.get(actor.uuid);
    if (queue) {
        if (request.id && queue.some(entry => entry.id === request.id)) return;
        if (request.reason === "condition") {
            request.uuids = request.uuids.filter(uuid => !queue.some(entry => entry.uuids.includes(uuid) &&
                (entry.reason === "save" || entry.statuses.some(status => request.statuses.includes(status)))));
            if (!request.uuids.length) return;
        }
        queue.push(request);
        return;
    }
    queue = [request];
    reviews.set(actor.uuid, queue);
    void processReviews(actor, queue);
}

async function processReviews(actor, queue) {
    while (queue.length) {
        try {
            await review(actor, queue[0]);
        } catch (error) {
            reportError(error);
        }
        queue.shift();
    }
    reviews.delete(actor.uuid);
}

async function review(actor, {uuids, reason, roll, statuses}) {
    let effects = concentrationEffects(actor).filter(effect => uuids.includes(effect.uuid));
    if (!effects.length) return;
    let current = effect => actor.effects.get(effect.id) === effect && effect.active &&
        effect.statuses.has(CONFIG.specialStatusEffects.CONCENTRATING);
    let valid = () => game.users.activeGM?.isSelf && reviewModes()[reason] &&
        (!statuses || incapacitatingStatuses(actor).some(status => statuses.includes(status))) && effects.some(current);
    if (!valid()) return;
    let escape = foundry.utils.escapeHTML;
    let spells = effects.map(effect => escape(effect.getFlag("dnd5e", "item")?.name ?? effect.name));
    let result = Number.isFinite(roll?.total) && Number.isFinite(roll?.dc) ? ` (${roll.total} vs. DC ${roll.dc})` : "";
    let event = reason === "save" ? `failed a Concentration save${result}` : "gained an incapacitating condition";
    let content = `<section style="padding:14px 16px;border:1px solid #a9a2eb;border-radius:10px;background:linear-gradient(135deg,#252045,#182d3c);color:#f1efff;overflow-wrap:anywhere">
        <p><strong>${escape(actor.name)}</strong> ${event} while concentrating on <strong>${spells.join(", ")}</strong>.</p>
        <p>End the listed Concentration effects or let them continue.</p>
    </section>`;

    let choice = await buttons({userId: game.user.id, actorName: actor.name, valid},
        "GM Concentration Review", content, [
            ["End Concentration", "end"],
            ["Keep Concentrating", "keep"]
        ], {notice: true});
    if (choice !== "end" || !valid()) return;
    for (let effect of effects) if (current(effect)) await actor.endConcentration(effect.id);
}

function configure() {
    for (let [event, id] of listeners) Hooks.off(event, id);
    listeners = [];
    let modes = reviewModes();
    let listen = (event, handler) => listeners.push([event, Hooks.on(event, handler)]);
    if (modes.save) {
        listen("midi-qol.preCheckSaves", rememberSave);
        listen("midi-qol.RollComplete", checkSave);
    }
    if (!modes.condition) return;
    listen("preCreateActiveEffect", (effect, _data, options) => rememberEffect(effect, {}, options));
    listen("preUpdateActiveEffect", (effect, change, options) => {
        if ("statuses" in change || "disabled" in change || "transfer" in change) rememberEffect(effect, change, options);
    });
    listen("preCreateItem", (item, _data, options) => rememberItem(item, null, options));
    listen("preUpdateItem", beforeItemUpdate);
    if (!game.user.isGM) return;
    for (let type of ["ActiveEffect", "Item"]) {
        listen("create" + type, afterChange);
        listen("update" + type, (doc, _change, options) => afterChange(doc, options));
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

Hooks.once("ready", () => {
    configure();
    Hooks.on("midi-qol.ConfigSettingsChanged", configure);
});
