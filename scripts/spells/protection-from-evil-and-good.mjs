import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {requireRecipient} from "../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {buttons} from "../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let spell = "protectionFromEvilAndGood";
let types = new Set(["aberration", "celestial", "elemental", "fey", "fiend", "undead"]);
let conditions = new Set(["charmed", "frightened", "possessed", "possession"]);
let ward = effect => effect.flags?.[moduleId]?.[spell];
let blocked = status => typeof status === "string" && conditions.has(status.toLowerCase());
let statusChange = change => ["macro.StatusEffect", "StatusEffect", "macro.CE", "macro.CUB"].includes(change.key) && blocked(change.value);

function affliction(effect) {
    if (blocked(effect.name?.trim()) || effect.flags?.dnd5e?.riders?.statuses?.some(blocked)) return true;
    if (effect.documentName === "ActiveEffect") return chrisPremades.utils.effectUtils.getConditions(effect).intersection(conditions).size > 0;
    return Array.from(effect.statuses ?? []).some(blocked) || effect.flags?.["chris-premades"]?.conditions?.some(blocked) ||
        effect.changes?.some(statusChange);
}

function originItem(effect) {
    return (effect.origin && MidiQOL.getItemFromEffectOrigin(effect.origin)) ||
        (effect.flags?.dae?.itemUuid && fromUuidSync(effect.flags.dae.itemUuid, {strict: false}));
}

function sourceActor(effect) {
    let item = originItem(effect);
    if (item?.actor) return item.actor;
    let source = effect.origin && fromUuidSync(effect.origin, {strict: false});
    if (source?.documentName === "Actor") return source;
    return source?.actor ?? source?.parent?.actor ?? (source?.parent?.documentName === "Actor" ? source.parent : undefined);
}

function relevantSource(effect) {
    let source = sourceActor(effect);
    if (!source) return;
    let type = chrisPremades.utils.actorUtils.typeOrRace(source);
    if (type) return types.has(type);
}

function filterEffect(data, actor, protectedActor) {
    if (ward(data)) {
        let copy = data.toObject?.() ?? foundry.utils.deepClone(data);
        copy.flags[moduleId][spell] = {existing: actor.appliedEffects.filter(affliction).map(effect => effect.uuid)};
        return copy;
    }
    if (!protectedActor || !affliction(data) || !relevantSource(data)) return data;
    let copy = data.toObject?.() ?? foundry.utils.deepClone(data);
    copy.statuses = Array.from(copy.statuses ?? []).filter(status => !blocked(status));
    let riders = copy.flags?.dnd5e?.riders;
    if (riders?.statuses) riders.statuses = riders.statuses.filter(status => !blocked(status));
    let cpr = copy.flags?.["chris-premades"];
    if (cpr?.conditions) cpr.conditions = cpr.conditions.filter(status => !blocked(status));
    copy.changes = (copy.changes ?? []).filter(change => !statusChange(change));
    if (copy.statuses.length || riders?.statuses?.length || cpr?.conditions?.length) return copy;
    if (blocked(copy.name?.trim())) return;
    if (copy.changes.some(change => !/^flags\.midi-qol\.(Activity)?OverTime/.test(change.key) ||
        /damageRoll\s*=/i.test(change.value))) return copy;
}

function createEffects(wrapped, data = [], options = {}) {
    let actor = options.parent;
    if (options.isUndo || actor?.documentName !== "Actor" || !data.some(effect => ward(effect) || affliction(effect))) {
        return wrapped(data, options);
    }
    let active = actor.effects.some(effect => effect.active && ward(effect));
    let filtered = data.map(effect => filterEffect(effect, actor, active)).filter(Boolean);
    return filtered.length ? wrapped(filtered, options) : Promise.resolve([]);
}

Hooks.on("preUpdateActiveEffect", (effect, changes, options) => {
    let actor = effect.parent;
    if (options.isUndo || actor?.documentName !== "Actor" || !affliction(changes) ||
        !actor.effects.some(other => other.active && ward(other)) || !relevantSource(effect)) return;
    if (changes.statuses) changes.statuses = Array.from(changes.statuses).filter(status => !blocked(status) || effect.statuses.has(status));
    let cpr = changes.flags?.["chris-premades"];
    let riders = changes.flags?.dnd5e?.riders;
    if (cpr?.conditions) cpr.conditions = cpr.conditions.filter(status => !blocked(status) || effect.flags["chris-premades"]?.conditions?.includes(status));
    if (riders?.statuses) riders.statuses = riders.statuses.filter(status => !blocked(status) || effect.flags.dnd5e?.riders?.statuses?.includes(status));
    if (changes.changes) changes.changes = changes.changes.filter(change => !statusChange(change) ||
        effect.changes.some(old => old.key === change.key && old.value === change.value));
});

function candidates(effect) {
    let existing = ward(effect)?.existing;
    if (!existing?.length || !effect.active || !effect.parent.effects.has(effect.id)) return [];
    return effect.parent.appliedEffects.filter(other => existing.includes(other.uuid) && affliction(other) && relevantSource(other) !== false);
}

function matchesRepeat(effect, workflow) {
    let activity = workflow?.saveActivity;
    if (!activity || !relevantSource(effect)) return false;
    let item = originItem(effect);
    return effect.changes.some(change => {
        if (change.key.startsWith("flags.midi-qol.ActivityOverTime")) {
            let reference = String(change.value);
            if (reference === activity.uuid) return true;
            if (!item?.actor || item.id !== activity.item.id) return false;
            let original = item.system.activities.get(activity.id);
            if (!original || (reference !== original.identifier && reference !== original.uuid)) return false;
            return activity.item.actor?.uuid === item.actor.uuid || (activity.item.flags["midi-qol"]?.syntheticItem &&
                activity.item.actor?.uuid === effect.parent.uuid);
        }
        if (!change.key.startsWith("flags.midi-qol.OverTime") || !workflow.workflowOptions?.isOverTime ||
            sourceActor(effect)?.uuid !== workflow.actor?.uuid) return false;
        let parts = change.value.split(change.value.includes("#") ? "#" : ",");
        let field = key => parts.find(part => part.trim().split("=")[0].trim() === key)?.split("=").slice(1).join("=").trim();
        return (field("name") || field("label") || effect.name).replace(/"/g, "") === activity.name;
    });
}

function automaticSave(tokenUuid, workflow) {
    if (!workflow?.saveActivity) return false;
    let actor = fromUuidSync(tokenUuid, {strict: false})?.actor;
    return !!actor?.effects.some(effect => ward(effect) && candidates(effect).some(other => matchesRepeat(other, workflow)));
}

Hooks.once("init", () => {
    CONFIG.MachinationsWardSave = automaticSave;
    libWrapper.register(moduleId, "CONFIG.ActiveEffect.documentClass.createDocuments", createEffects, "MIXED");
});

Hooks.on("midi-qol.preTargetSave", (target, workflow, details) => {
    if (details.rollType !== "save" || !target.actor.effects.some(effect => ward(effect) && effect.active)) return;
    let automatic = automaticSave(target.document.uuid, workflow);
    details.workflowOptions = {...details.workflowOptions, mmmWardAutomatic: automatic};
    if (!automatic || details.advantageByChoice || !details.modifierTracker || details.rollAbilities.length !== 1) return;
    details.advantageByChoice = {[details.rollAbilities[0]]: {
        tracker: details.modifierTracker, hasAdvantage: details.advantage, hasDisadvantage: details.disadvantage,
        defaultButton: details.advantage === details.disadvantage ? "normal" : details.advantage ? "advantage" : "disadvantage"
    }};
});

async function saveContext({trigger: {entity, actor, saveId, config, message}}) {
    let midi = config.midiOptions ?? {};
    let gm = game.users.activeGM;
    if (!gm?.active || config.simulate || midi.simulate || config.evaluate === false || midi.isConcentrationCheck ||
        config.hookNames?.some(name => ["concentration", "deathSave"].includes(name)) || midi.workflowOptions?.mmmWardAutomatic) return;
    let possible = candidates(entity);
    if (!possible.length) return;
    let workflow = midi.workflow ?? (midi.workflowId && MidiQOL.Workflow.getWorkflow(midi.workflowId));
    if (workflow?.aborted || possible.some(effect => matchesRepeat(effect, workflow))) return;
    let uuid = midi.saveItemUuid || workflow?.saveItem?.uuid;
    let cardId = config.event?.target?.closest?.("[data-message-id]")?.dataset.messageId;
    let card = cardId && game.messages.get(cardId);
    let item = workflow?.saveItem ?? (uuid ? fromUuidSync(uuid, {strict: false}) : card?.getAssociatedItem?.());
    if (item && !item.flags["midi-qol"]?.syntheticItem) {
        possible = possible.filter(effect => {
            let origin = originItem(effect);
            if (origin) return origin.uuid === item.uuid;
            let source = sourceActor(effect);
            return source ? source.uuid === item.actor?.uuid : item.effects?.some(affliction);
        });
    }
    if (!possible.length) return;
    let valid = () => !workflow?.aborted && gm.active && candidates(entity).some(effect => possible.includes(effect));
    let escape = foundry.utils.escapeHTML;
    let ability = CONFIG.DND5E.abilities[saveId]?.label ?? saveId ?? "Ability";
    let content = `<p><strong>${escape(actor.name)}</strong> is making a ${escape(ability)} save${item ? " against " + escape(item.name) : ""}.</p>
        <p>Is this a repeat save against an existing charm, fear or possession caused by an Aberration, Celestial, Elemental, Fey, Fiend or Undead?</p>
        <ul>${possible.map(effect => `<li>${escape(effect.name)} · ${escape(sourceActor(effect)?.name ?? "Unknown source")}</li>`).join("")}</ul>
        <p>Approval offers the roller advantage for this save.</p>`;
    let answer = await buttons({userId: gm.id, actorName: actor.name, valid, rollMode: message?.rollMode},
        entity.name, content, [["Offer Advantage", "approve"], ["Skip", "skip"]],
        {reaction: {feature: spell, stage: "review", img: entity.img}});
    if (answer === "approve" && valid()) return {type: "advantage", label: "Protection from Evil and Good · GM approved"};
}

async function showWard({trigger: {entity, token}}) {
    if (!token || !entity.active || !entity.parent.effects.has(entity.id) || !globalThis.Sequence) return;
    let item = originItem(entity);
    let {itemUtils, animationUtils} = chrisPremades.utils;
    if (!item || !animationUtils.sequencerCheck() || itemUtils.getConfig(item, "playAnimation") === false) return;
    let file = (itemUtils.getConfig(item, "wardAnimation") ?? "jb2a.shield.01.loop.blue").trim();
    let opacity = Number(itemUtils.getConfig(item, "wardOpacity") ?? 45);
    if (!file || !Number.isFinite(opacity) || opacity <= 0) return;
    try {
        if (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file)) {
            return ui.notifications.warn("Protection from Evil and Good could not find its ward animation. Check the Medkit path.");
        }
        await new Sequence().effect().origin(entity.uuid).file(file).attachTo(token, {bindAlpha: true})
            .scaleToObject(1.6).opacity(Math.min(100, opacity) / 100).fadeIn(350).fadeOut(350)
            .persist().tieToDocuments([entity, token.document]).play();
    } catch (error) {
        console.warn("MMM could not display the Protection from Evil and Good ward", error);
    }
}

Hooks.on("updateActiveEffect", (effect, changes) => {
    if (!ward(effect) || changes.disabled === undefined || effect.parent?.documentName !== "Actor" ||
        !game.users.activeGM?.isSelf || !globalThis.Sequencer) return;
    if (effect.disabled) return Sequencer.EffectManager.endEffects({origin: effect.uuid});
    return showWard({trigger: {entity: effect, token: chrisPremades.utils.actorUtils.getFirstToken(effect.parent)}});
});

registerItemMacros({
    identifier: "mmmProtectionFromEvilAndGood", name: "Protection from Evil and Good",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: requireRecipient}]},
    save: [{pass: "context", priority: 50, macro: saveContext}],
    effect: [{pass: "created", priority: 50, macro: showWard}]
});
