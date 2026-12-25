import {pointsLine} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=4f20b322f76d35425579";
import {addMetamagicCost, canChooseMetamagic, refundRejectedCast, reservedDistantPoint} from "./metamagic-options.mjs?mmm=4f20b322f76d35425579";
import {castingElements, elements, transmutedDamageUpdates} from "./transmuted-damage.mjs?mmm=4f20b322f76d35425579";
import "./metamagic-cast-card.mjs?mmm=4f20b322f76d35425579";
import "./metamagic-overtime.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let option = "mmmTransmutedSpell";
let plans = new WeakMap();
let splits = new WeakMap();
let spending = new WeakMap();
let costs = new WeakMap();
let colors = {acid: "#c5f33b", cold: "#99ecff", fire: "#ff803f", lightning: "#ffe45c", poison: "#5cd278", thunder: "#be9dff"};

function pointPool(feature, workflow) {
    if (prepaid(feature)) return feature;
    let target = feature.system.activities.get("utilityMeTSclass")?.consumption.targets[0];
    if (target?.type !== "itemUses") return;
    let actor = workflow.actor;
    let pool = actor.items.get(target.target);
    if (!pool && target.target === "sorcery-points") pool = actor.itemTypes.feat.find(item => item.system.identifier === target.target);
    let options = workflow.workflowOptions;
    let reserved = reservedDistantPoint(workflow) + (options.mmmQuickenedSpell ? 2 : 0) + (options.mmmSubtleSpell ? 1 : 0);
    if (pool?.system.uses.value >= 1 + reserved) return pool;
}

async function choose(item, sources, feature) {
    let escape = foundry.utils.escapeHTML;
    let label = type => escape(CONFIG.DND5E.damageTypes[type].label);
    let groups = sources.map(from => `<optgroup label="Replace ${label(from)}">${elements.filter(to => to !== from)
        .map(to => `<option value="${from}/${to}">${label(from)} → ${label(to)}</option>`).join("")}</optgroup>`);
    let spec = {window: {title: "Transmuted Spell", icon: "fa-solid fa-flask"}, classes: ["mmm-transmute-dialog"],
        modal: false, rejectClose: false, position: {width: 420},
        content: `<section>${pointsLine(item.actor, feature)}<strong>${escape(item.name)}</strong><label>Damage for this casting<select name="change">${groups.join("")}</select></label></section>`,
        buttons: [{action: "normal", label: "Cast normally", default: true}],
        ok: {action: "transmute", label: "Transmute · 1 Sorcery Point", default: false}};
    let Dialog = foundry.applications.api.DialogV2;
    let owner = game.user.isGM && chrisPremades.utils.socketUtils.firstOwner(item.actor, true);
    let answer = owner && owner !== game.user.id ? await Dialog.query(owner, "input", spec) : await Dialog.input(spec);
    let [from, to] = answer?.change?.split("/") ?? [];
    if (sources.includes(from) && elements.includes(to) && from !== to) return {from, to, spellUuid: item.uuid};
}

function applyChoice(workflow, item, plan, change) {
    let updates = transmutedDamageUpdates(item, change);
    if (!Object.keys(updates).length) return;
    // dnd5e clones this temporary Midi item again before scaling. Preserve earlier changes on its prepared activity.
    for (let [path, value] of Object.entries(updates)) foundry.utils.setProperty(item._source, path, value);
    workflow.workflowOptions = {...workflow.workflowOptions, [option]: change};
    if (workflow.defaultDamageType === change.from) workflow.defaultDamageType = change.to;
    plan.change = change;
}

function concentrationChoice(actor, item) {
    let matching = [...actor.concentration.effects].filter(effect => effect.flags.dnd5e?.item?.id === item.id);
    if (matching.length === 1) return matching[0].flags[moduleId]?.transmutedSpell;
}

async function prepare({activity, config, message, trigger: {entity: feature}}) {
    let workflow = config.workflow, options = workflow.workflowOptions, item = activity.item;
    if (item.type !== "spell" || item === workflow.actor.items.get(item.id) || activity.type === "cast" ||
        workflow.aborted || plans.has(workflow)) return;
    let plan = {uuid: activity.uuid};
    plans.set(workflow, plan);
    let split = activity.type === "attack" && options.targetConfirmation === "never" && config.midiOptions?.targetsToUse?.size === 1;
    let previous = split && splits.get(message);
    let checks = config.midiOptions?.proceedChecks;
    if (previous?.uuid === activity.uuid && checks?.checkReaction === false && checks.checkBonusAction === false) {
        if (!config.sequenceId) splits.delete(message);
        if (previous.paid) applyChoice(workflow, item, plan, previous.change);
        return;
    }
    if (split && config.sequenceId) splits.set(message, plan);
    let sustained = chrisPremades.utils.workflowUtils.isSustainedRoll(workflow);
    if (options.isTriggered || options.triggeringWorkflowId || options.isOverTime || activity.isOverTimeFlag ||
        options["chris-premades"]?.multiWorkflowAttack !== undefined || sustained || activity.midiProperties?.automationOnly) {
        let parent = options.triggeringWorkflowId && MidiQOL.Workflow.getWorkflow(options.triggeringWorkflowId);
        let change = item.flags[moduleId]?.transmutedSpell ?? options[option] ?? parent?.workflowOptions[option];
        if (!change && sustained && !options.isTriggered && !options.triggeringWorkflowId && !options.isOverTime &&
            options["chris-premades"]?.multiWorkflowAttack === undefined) change = concentrationChoice(workflow.actor, item);
        if (change) applyChoice(workflow, item, plan, change);
        return;
    }
    if (!canChooseMetamagic(workflow, option) || !pointPool(feature, workflow)) return;
    let sources = castingElements(activity);
    if (!sources.length) return;
    let picked = selected(workflow, "Transmuted");
    if (picked === false) return;
    let [from, to] = picked?.change?.split("/") ?? [];
    let change = picked === undefined ? await choose(item, sources, feature) : sources.includes(from) && elements.includes(to) && from !== to && {from, to, spellUuid: item.uuid};
    if (!change) return;
    if (workflow.aborted || workflow.actor.items.get(feature.id) !== feature || !pointPool(feature, workflow) ||
        !canChooseMetamagic(workflow, option) || !castingElements(activity).includes(change.from)) {
        ui.notifications.warn("Transmuted Spell availability changed. Start the cast again.");
        return true;
    }
    plan.feature = feature;
    applyChoice(workflow, item, plan, change);
}

async function commit(activity, config, card, consume, plan) {
    let workflow = config.workflow, pool = pointPool(plan.feature, workflow);
    if (workflow.aborted || workflow.actor.items.get(plan.feature.id) !== plan.feature || !pool ||
        !canChooseMetamagic(workflow, option, {alreadySelected: true})) {
        ui.notifications.warn("This casting can no longer use Transmuted Spell. Start the cast again.");
        return false;
    }
    let previous = card.data?.flags?.dnd5e?.use?.consumed;
    if (!prepaid(pool)) costs.set(config, pool);
    try {
        let result = await consume(config, card);
        if (result === false) await refundRejectedCast(activity, card, previous);
        else plan.paid = true;
        return result;
    } finally {
        costs.delete(config);
    }
}

Hooks.on("dnd5e.preUseActivity", (activity, config, _dialog, card) => {
    let plan = plans.get(config.workflow);
    if (!plan?.change || plan.uuid !== activity.uuid) return;
    foundry.utils.setProperty(card, "data.flags." + moduleId + ".transmutedSpell", plan.change);
    if (!plan.feature || plan.prepared === activity) return;
    plan.prepared = activity;
    let scale = activity._prepareUsageScaling.bind(activity);
    activity._prepareUsageScaling = async (usage, message, item) => {
        await scale(usage, message, item);
        let scaled = item.system.activities.get(activity.id);
        let consume = scaled.consume.bind(scaled);
        scaled.consume = (cast, card) => {
            scaled.consume = consume;
            if (!spending.has(item.actor)) spending.set(item.actor, new foundry.utils.Semaphore(1));
            return spending.get(item.actor).add(commit, scaled, cast, card, consume, plan);
        };
    };
});

Hooks.on("dnd5e.activityConsumption", (_activity, config, _card, updates) => {
    let pool = costs.get(config);
    if (pool && !addMetamagicCost(updates, pool, 1, reservedDistantPoint(config.workflow))) {
        ui.notifications.warn("This casting needs one more Sorcery Point for Transmuted Spell.");
        return false;
    }
});

Hooks.on("dnd5e.preBeginConcentrating", (_actor, item, data) => {
    let change = item.flags[moduleId]?.transmutedSpell;
    if (change) foundry.utils.setProperty(data, "flags." + moduleId + ".transmutedSpell", change);
});

Hooks.on("midi-qol.premades.preApplyDynamicEffects", workflow => {
    let change = workflow.item?.flags[moduleId]?.transmutedSpell;
    if (change) workflow.castData = {...workflow.castData, [option]: change};
});

async function animate(workflow, feature, type) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!workflow.token || !itemUtils.getConfig(feature, "playAnimation") || !globalThis.Sequence) return;
        let file = itemUtils.getConfig(feature, "elementalAnimation")?.trim();
        let opacity = Math.clamp(Number(itemUtils.getConfig(feature, "animationOpacity")) / 100, 0, 1);
        if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
        let sequence = new Sequence();
        let effect = sequence.effect().file(file).atLocation(workflow.token).scaleToObject(1.6)
            .tint(colors[type]).duration(850).fadeOut(200).opacity(opacity);
        let card = workflow.chatCard;
        if (card?.whisper.length) effect.forUsers([...new Set([...card.whisper, ...(!card.blind ? [game.user.id] : [])])]);
        await sequence.play();
    } catch (error) {
        console.warn("Transmuted Spell animation could not play", error);
    }
}

Hooks.on("midi-qol.premades.preStart", workflow => {
    let plan = plans.get(workflow);
    if (!plan?.paid || plan.animated || workflow.aborted || !workflow.itemUseComplete) return;
    plan.animated = true;
    void animate(workflow, plan.feature, plan.change.to);
});

registerMetamagic({identifier: "metamagicTransmutedSpell", name: "Metamagic: Transmuted Spell", version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: 28, macro: prepare}]}}, ({activity, config, trigger: {entity}}) => {
    if (!pointPool(entity, config.workflow) || activity.item.type !== "spell") return;
    let sources = castingElements(activity);
    if (sources.length) return {elements: sources.flatMap(from => elements.filter(to => to !== from).map(to => [from + "/" + to, CONFIG.DND5E.damageTypes[from].label + " → " + CONFIG.DND5E.damageTypes[to].label]))};
});
