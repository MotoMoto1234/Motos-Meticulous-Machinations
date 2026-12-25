import {pointsLine} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {effectMark} from "./metamagic-overtime.mjs?mmm=4f20b322f76d35425579";
import {prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=4f20b322f76d35425579";
import {canChooseMetamagic, reservedDistantPoint} from "./metamagic-options.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let offered = new WeakSet();
let castItems = new WeakMap();
let spending;

function costActivity(feature, workflow) {
    if (prepaid(feature)) return feature;
    let activity = feature.system.activities.get("utilityMeHSclass");
    let cost = activity?.consumption.targets[0];
    let pool = feature.actor.items.get(cost?.target);
    if (cost?.type === "itemUses" && pool?.system.uses?.value >= 2 + reservedDistantPoint(workflow)) return activity;
}

async function chooseTarget(feature, spell, targets) {
    let escape = foundry.utils.escapeHTML;
    let {genericUtils} = chrisPremades.utils;
    let hide = genericUtils.getCPRSetting("hideNames");
    let unknown = 0;
    let cards = targets.map(({document: token}, index) => {
        let name = hide && token.disposition <= 0 ? `${genericUtils.translate("CHRISPREMADES.UnknownTarget")} (${++unknown})` : token.name;
        let portrait = token.texture.src ? `<img alt="" src="${escape(token.texture.src)}">` : "";
        return `<label class="ward-choice"><input type="radio" name="curse" value="${index}" ${targets.length === 1 ? "checked" : ""}>
            <span class="ward-card"><span class="ward-portrait" aria-hidden="true"><i class="fa-solid fa-eye"></i>${portrait}</span>
            <span class="ward-name">${escape(name)}</span><i class="ward-mark fa-solid fa-eye" aria-hidden="true"></i></span></label>`;
    });
    let content = document.createElement("div");
    content.innerHTML = `<section class="ward-panel">${pointsLine(feature.actor, feature)}<header><strong>${escape(spell)}</strong></header>
        <p>Choose one creature. It has disadvantage on every save against this casting.</p>
        <div class="ward-grid" role="radiogroup" aria-label="Creature to curse">${cards.join("")}</div></section>`;
    return foundry.applications.api.DialogV2.wait({window: {title: feature.name, icon: "fa-solid fa-eye"},
        classes: ["mmm-heightened-dialog"], position: {width: 460}, modal: false, rejectClose: false, content,
        buttons: [{action: "skip", label: "Skip", default: true, callback: () => null},
            {action: "curse", label: prepaid(feature) ? "Curse" : "Curse · 2 Sorcery Points", disabled: targets.length !== 1,
                callback: (_event, button) => targets[button.form.querySelector("input[name=curse]:checked")?.value]}],
        render: (_event, dialog) => {
            let confirm = dialog.element.querySelector("button[data-action=curse]");
            dialog.element.addEventListener("change", () => {confirm.disabled = !dialog.element.querySelector("input[name=curse]:checked");});
            for (let image of dialog.element.querySelectorAll(".ward-portrait img")) {
                image.addEventListener("error", () => image.remove(), {once: true});
                if (image.complete && !image.naturalWidth) image.remove();
            }
        }});
}

async function heighten({workflow, trigger: {entity: feature}}) {
    let options = workflow.workflowOptions;
    if (workflow.item.type !== "spell" || workflow.aborted || offered.has(workflow) ||
        options.isOverTime || options.isTriggered || options.triggeringWorkflowId || workflow.item.flags?.[moduleId]?.heightenedSpell ||
        workflow.chatCard?.getFlag(moduleId, "heightenedSpell") ||
        options["chris-premades"]?.multiWorkflowAttack !== undefined ||
        workflow.activity.isOverTimeFlag || workflow.activity.midiProperties?.automationOnly ||
        chrisPremades.utils.workflowUtils.isSustainedRoll(workflow) || !canChooseMetamagic(workflow, "mmmHeightenedSpell") ||
        !costActivity(feature, workflow)) return;
    let choice = selected(workflow, "Heightened");
    if (choice === false) return;
    let eligible = token => token.actor?.system.isCreature && !workflow.workflowOptions.mmmCarefulSpellTargets?.includes(token.document.uuid);
    let targets = [...workflow.targets].filter(eligible);
    if (!targets.length) return;
    if (!workflow.saveActivity?.save && !await hasDelayedSave(workflow.activity)) return;
    if (offered.has(workflow)) return;
    offered.add(workflow);
    let phase = workflow.currentAction;
    let target = targets.find(t => choice?.targets?.includes(t.document.uuid)) ?? await chooseTarget(feature, workflow.item.name, targets);
    if (!target) return;
    spending ??= new foundry.utils.Semaphore(1);
    await spending.add(async () => {
        if (workflow.aborted || workflow.currentAction !== phase || !workflow.targets.has(target) ||
            !target.document.parent.tokens.has(target.id) || !eligible(target) ||
            (!prepaid(feature) && workflow.actor.items.get(feature.id) !== feature) || !canChooseMetamagic(workflow, "mmmHeightenedSpell")) return;
        let activity = costActivity(feature, workflow);
        if (!activity) return;
        let message = {};
        if (!prepaid(feature) && !await activity.consume({consume: {resources: true}}, message) && !message.data?.flags?.dnd5e?.use?.consumed) return;
        let mark = {tokenUuid: target.document.uuid, actorUuid: target.actor.uuid, spellUuid: workflow.item.uuid,
            castId: workflow.itemCardUuid || workflow.id};
        workflow.workflowOptions = {...workflow.workflowOptions, mmmHeightenedSpell: mark};
        workflow.castData = {...workflow.castData, mmmHeightenedSpell: mark};
        if (workflow.item !== workflow.actor.items.get(workflow.item.id)) castItems.set(workflow.item, mark);
        let card = workflow.chatCard;
        let concentration = workflow.actor.effects?.get(card?.system.concentration);
        if (concentration) await concentration.setFlag(moduleId, "heightenedSpell", mark);
        if (card) await card.setFlag(moduleId, "heightenedSpell", mark);
    });
}

export async function hasDelayedSave(activity) {
    for (let link of activity.effects ?? []) {
        if (!link.effect || link.effect.transfer || link.effect.type === "enchantment" ||
            activity.relevantLevel < (link.level?.min ?? -Infinity) || activity.relevantLevel > (link.level?.max ?? Infinity)) continue;
        for (let change of link.effect.changes) {
            if (change.key.startsWith("flags.midi-qol.ActivityOverTime")) {
                let repeat = await fromUuid(change.value) ?? activity.item.system.activities.find(a => a.identifier === change.value);
                if (repeat?.save) return true;
            } else if (change.key.startsWith("flags.midi-qol.OverTime")) {
                let value = String(change.value);
                let type = value.match(/(?:^|[,#])\s*rollType\s*=\s*([^,#|]+)/i)?.[1].trim();
                if ((!type || type === "save") && /(?:^|[,#])\s*saveAbility\s*=\s*\w/i.test(value)) return true;
            }
        }
    }
    return false;
}

Hooks.on("preCreateActiveEffect", effect => {
    if (effectMark(effect) || !effect.origin?.includes(".ActiveEffect.")) return;
    let mark = effectMark(fromUuidSync(effect.origin, {strict: false}));
    if (mark && mark.actorUuid === effect.parent?.uuid) effect.updateSource({["flags." + moduleId + ".heightenedSpell"]: mark});
});

Hooks.once("ready", () => {
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.dispatchFlashRollsSaves", function (wrapped, requests, type, ...args) {
        if (type !== "save" || requests.length < 2 || !saveMark(this)) return wrapped(requests, type, ...args);
        // Flash Rolls accepts one pair of modifiers for an entire request.
        let groups = Map.groupBy(requests, row => Number(!!row.advantage) + 2 * Number(!!row.disadvantage));
        if (groups.size === 1) return wrapped(requests, type, ...args);
        for (let rows of groups.values()) this.dispatchFlashRollsSaves(rows, type, ...args);
    }, "MIXED");
    libWrapper.register(moduleId, "chrisPremades.utils.effectUtils.createEffect", function (wrapped, entity, data, options, ...rest) {
        let mark = castItems.get(options?.concentrationItem);
        if (mark && mark.actorUuid === entity.uuid) data = foundry.utils.mergeObject(data,
            {flags: {[moduleId]: {heightenedSpell: mark}}}, {inplace: false});
        return wrapped(entity, data, options, ...rest);
    }, "WRAPPER");
});

function saveMark(workflow) {
    let options = workflow.workflowOptions;
    let mark = options.mmmHeightenedSpell;
    if (mark && mark.spellUuid === workflow.item.uuid && mark.castId === (workflow.itemCardUuid || workflow.id)) return mark;
    if (options.isOverTime) {
        let uuid = workflow.activity.description?.chat?.match(/data-mmm-heightened="([^"]+)"/)?.[1];
        if (uuid) return effectMark(fromUuidSync(uuid, {strict: false}));
    }
    if (workflow.item.flags?.["midi-qol"]?.syntheticItem && workflow.item.flags[moduleId]?.heightenedSpell) {
        return workflow.item.flags[moduleId].heightenedSpell;
    }
    if (options.triggeringWorkflowId) {
        let parent = MidiQOL.Workflow.getWorkflow(options.triggeringWorkflowId);
        if (parent?.item.uuid === workflow.item.uuid) return parent.workflowOptions.mmmHeightenedSpell;
    }
    return workflow.chatCard?.getFlag(moduleId, "heightenedSpell");
}

Hooks.on("dnd5e.preRollSavingThrowV2", (config, dialog, message) => {
    let button = config.event?.target?.closest?.('[data-action="rollSave"], [data-action="rollRequest"][data-midi-overtime-actor-uuid]');
    let cardId = button?.closest("[data-message-id]")?.dataset.messageId;
    if (!cardId) return;
    let card = game.messages.get(cardId);
    if (!card) return;
    let mark;
    if (button.dataset.action === "rollSave") {
        mark = card.getFlag(moduleId, "heightenedSpell");
        let speaker = message.data.speaker;
        if (speaker?.token && mark?.tokenUuid !== `Scene.${speaker.scene}.Token.${speaker.token}`) return;
    } else {
        let effect = config.subject.appliedEffects.find(effect => effect.flags?.["midi-qol"]?.overtimeChatCardUuids?.includes(card.uuid));
        mark = effectMark(effect);
    }
    if (!mark || mark.actorUuid !== config.subject.uuid) return;
    config.disadvantage = true;
    let advantage = config.advantage || config.rolls?.[0]?.options?.advantage;
    dialog.options ??= {};
    dialog.options.defaultButton = advantage ? "normal" : "disadvantage";
    dialog.options.advantageMode = advantage ? CONFIG.Dice.D20Roll.ADV_MODE.NORMAL : CONFIG.Dice.D20Roll.ADV_MODE.DISADVANTAGE;
});

Hooks.on("midi-qol.preTargetSave", (target, workflow, details) => {
    if (details.rollType !== "save" || saveMark(workflow)?.tokenUuid !== target.document.uuid) return;
    let tracker = details.modifierTracker;
    tracker?.disadvantage.add("mmmHeightenedSpell", "Heightened Spell");
    details.disadvantage = tracker?.hasDisadvantage ?? true;
    // Midi recomputes single-ability saves on the rolling client unless it receives the per-ability tracker.
    if (!details.advantageByChoice && tracker && details.rollAbilities.length === 1) {
        details.advantageByChoice = {[details.rollAbilities[0]]: {tracker, hasAdvantage: details.advantage}};
    }
    for (let choice of Object.values(details.advantageByChoice ?? {})) {
        if (choice.tracker !== tracker) choice.tracker.disadvantage.add("mmmHeightenedSpell", "Heightened Spell");
        choice.hasDisadvantage = choice.tracker.hasDisadvantage;
        choice.defaultButton = choice.hasAdvantage === choice.hasDisadvantage ? "normal" : choice.hasAdvantage ? "advantage" : "disadvantage";
    }
    if (details.disadvantage) {
        workflow.advantageSaves?.delete(target);
        if (!details.advantage) workflow.disadvantageSaves?.add(target);
    }
});

registerMetamagic({identifier: "metamagicHeightenedSpell", name: "Metamagic: Heightened Spell", version: "1.0",
    midi: {actor: [{pass: "preambleComplete", priority: 100, macro: heighten}]}}, async ({activity, config, trigger: {entity}}) => costActivity(entity, config.workflow) && (config.workflow.saveActivity?.save || activity.save || await hasDelayedSave(activity)) && {targets: true, detail: "Choose one creature now or after targeting. Its saves against this casting have disadvantage."});
