import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {configureCasting} from "../metamagic-chooser.mjs?mmm=4f20b322f76d35425579";

let identifier = "forbiddenMagic";
let armed = new Set();
let casts = new WeakMap();
let splits = new WeakMap();
let pyrrhic = new WeakSet();
let concentrating = new WeakMap();
let ended = new WeakSet();
let queues = new WeakMap();
let artwork = {
    excessive: "icons/commodities/gems/gem-faceted-octagon-yellow.webp",
    inexorable: "icons/magic/control/debuff-chains-shackles-movement-blue.webp",
    pyrrhic: "icons/magic/life/heart-broken-red.webp"
};

function optionsFor(activity) {
    let {system} = activity.item;
    let options = [];
    if (system.properties.has("material") && system.materials.cost > 0) options.push("excessive");
    if (activity.requiresConcentration) options.push("inexorable");
    if (activity.type === "attack" || system.activities.some(a => a.type === "attack" &&
        (a.midiProperties?.automationOnly || chrisPremades.utils.activityUtils.getIdentifier(a) === "scorchingRayBolt"))) options.push("pyrrhic");
    return options;
}

function sorcererSpell(actor, item) {
    if (item.type !== "spell" || !item.system.level || item.flags.dnd5e?.cachedFor || item.system.linkedActivity) return false;
    let classes = actor.classes, source = String(item.system.sourceClass ?? "").toLowerCase();
    if (source) return source === "sorcerer" || source === classes.sorcerer?.id.toLowerCase();
    let casters = Object.values(classes).filter(c => c.system.spellcasting?.progression && c.system.spellcasting.progression !== "none");
    return casters.length === 1 && casters[0] === classes.sorcerer;
}

function slotLevel(actor, usage) {
    let slot = usage.spell?.slot;
    if (usage.cause || !(usage.consume === true || usage.consume?.spellSlot) || !/^(spell[1-9]|pact)$/.test(slot)) return;
    let pool = actor.system.spells[slot];
    if (pool?.value > 0 && pool.level >= 1 && pool.level <= 9) return pool.level;
}

async function choose(item, level, choices) {
    let details = {
        excessive: ["Excessive", "Waive the " + item.system.materials.cost + " gp material component.",
            "Take " + (2 * level) + " Force damage now, ignoring resistance and immunity."],
        inexorable: ["Inexorable", "Damage cannot break concentration on this spell.",
            "Gain 1 Exhaustion when this spell ends."],
        pyrrhic: ["Pyrrhic", "Every attack from this casting automatically hits and is a critical hit.",
            "Lose " + (4 * level) + " maximum HP once, until your next Long Rest."]
    };
    let rows = choices.map(key => {
        let [name, benefit, price] = details[key];
        return `<article class="${key}"><img src="${artwork[key]}" alt=""><div><strong>${name}</strong><p>${benefit}</p><b>${price}</b></div></article>`;
    }).join("");
    let spec = {window: {title: "Forbidden Magic", icon: "fa-solid fa-book-skull"}, modal: false, rejectClose: false,
        classes: ["mmm-inscription", "mmm-forbidden"], position: {width: 530},
        content: `<section class="mmm-scribe"><header><i class="fa-solid fa-book-skull"></i><div><small>Level ${level} spell slot</small><h2>${foundry.utils.escapeHTML(item.name)}</h2></div></header>${rows}</section>`,
        buttons: [{action: "normal", label: "Cast Normally", default: true}, ...choices.map(action => ({action, label: details[action][0]}))]};
    let owner = game.user.isGM && chrisPremades.utils.socketUtils.firstOwner(item.actor, true);
    let Dialog = foundry.applications.api.DialogV2;
    return owner && owner !== game.user.id ? Dialog.query(owner, "wait", spec) : Dialog.wait(spec);
}

function waive(item) {
    item.system.properties.delete("material");
    item._source.system.properties = item._source.system.properties.filter(key => key !== "material");
}

function stale() {
    ui.notifications.warn("Forbidden Magic or the selected slot changed. Start the cast again.");
    return true;
}

async function prepare({activity, config, dialog, message, trigger: {entity: feature}}) {
    let workflow = config.workflow, item = activity.item;
    let {actor, workflowOptions: options} = workflow;
    if (workflow.aborted || item.type !== "spell" || item === actor.items.get(item.id) || casts.has(workflow)) return;
    if (Number.isInteger(options["chris-premades"]?.multiWorkflowAttack)) {
        if (activity.type === "attack" && item.flags[moduleId]?.pyrrhicCast === feature.uuid) pyrrhic.add(workflow);
        return;
    }
    if (options.triggeringWorkflowId) {
        let parent = MidiQOL.Workflow.getWorkflow(options.triggeringWorkflowId);
        if (activity.type === "attack" && pyrrhic.has(parent) && parent.item.uuid === item.uuid) pyrrhic.add(workflow);
        return;
    }
    if (options.isOverTime || options.isTriggered || activity.isOverTimeFlag || activity.midiProperties?.automationOnly ||
        activity.type === "cast" || chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)) return;
    let split = activity.type === "attack" && options.targetConfirmation === "never" && config.midiOptions?.targetsToUse?.size === 1;
    let prior = split && splits.get(message), checks = config.midiOptions?.proceedChecks;
    if (prior?.uuid === activity.uuid && checks?.checkReaction === false && checks.checkBonusAction === false) {
        if (!config.sequenceId) splits.delete(message);
        if (!prior.choice) return;
        if (!prior.committed) return stale();
        config.consume = false;
        config.spell = {slot: prior.slot};
        config.concentration = {begin: false};
        dialog.configure = false;
        if (prior.choice === "pyrrhic") pyrrhic.add(workflow);
        if (prior.choice === "excessive") waive(item);
        return;
    }
    if (!activity.requiresSpellSlot || !activity.consumption.spellSlot || !sorcererSpell(actor, item) ||
        config.consume === false || config.consume?.spellSlot === false || config.cause) return;
    let manual = !chrisPremades.utils.itemUtils.getConfig(feature, "automaticPrompt");
    if (manual && !armed.has(feature.uuid)) return;
    let choices = optionsFor(activity);
    if (!choices.length) return;
    let cast = {uuid: activity.uuid, feature, manual};
    casts.set(workflow, cast);
    if (split && config.sequenceId) splits.set(message, cast);
    let usage = await configureCasting({activity, config, dialog});
    if (!usage) return true;
    let level = slotLevel(actor, usage);
    if (!level) return;
    if (!usage.concentration?.begin) choices = choices.filter(key => key !== "inexorable");
    if (!choices.length) return;
    let choice = await choose(item, level, choices);
    if (!choice) return true;
    if (choice === "normal") {
        cast.normal = true;
        return;
    }
    if (!choices.includes(choice) || workflow.aborted || actor.items.get(feature.id) !== feature ||
        level !== slotLevel(actor, usage) || (manual && !armed.has(feature.uuid))) return stale();
    Object.assign(cast, {choice, level, slot: usage.spell.slot});
    if (choice === "excessive") waive(item);
}

registerItemMacros({identifier, name: "Forbidden Magic", version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: -99, macro: prepare}]}});

Hooks.on("midi-qol.preTargetingV2", async ({workflow, usage, dialog, message}) => {
    if (workflow.token || workflow.activity?.item?.type !== "spell" || casts.has(workflow)) return;
    let entity = workflow.actor?.itemTypes.feat.find(item => item.flags["chris-premades"]?.info?.identifier === identifier);
    if (entity && await prepare({activity: workflow.activity, config: usage, dialog, message, trigger: {entity}})) return false;
});

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"].config ?? {};
    for (let key of Object.keys(next)) if (Object.hasOwn(old, key)) next[key] = old[key];
});

Hooks.on("midi-qol.preTargeting", ({activity}) => {
    if (activity.id !== "ArmForbidden2024" || activity.item.flags["chris-premades"]?.info?.identifier !== identifier) return;
    let feature = activity.actor.items.get(activity.item.id);
    if (!feature) return false;
    if (chrisPremades.utils.itemUtils.getConfig(feature, "automaticPrompt")) {
        ui.notifications.info("Forbidden Magic already prompts automatically. Disable automatic prompts in the Medkit to arm it manually.");
    } else {
        if (!armed.delete(feature.uuid)) armed.add(feature.uuid);
        ui.notifications.info(armed.has(feature.uuid) ? "Forbidden Magic is armed for the next eligible spell." : "Forbidden Magic disarmed.");
    }
    return false;
});

Hooks.on("dnd5e.preActivityConsumption", (activity, config) => {
    let cast = casts.get(config.workflow);
    if (cast?.choice !== "excessive" || cast.uuid !== activity.uuid) return;
    if (config.consume === true) config.consume = {action: true, spellSlot: true, resources: true};
    let indexes = config.consume?.resources;
    if (!indexes) return;
    let targets = activity.consumption.targets;
    config.consume.resources = Array.from(indexes === true ? targets.keys() : indexes).filter(i => targets[i].type !== "material");
});

Hooks.on("dnd5e.activityConsumption", (activity, config, _message, updates) => {
    let workflow = config.workflow, cast = casts.get(workflow);
    if (!cast?.choice || cast.uuid !== activity.uuid) return;
    let {actor} = workflow;
    if (workflow.aborted || actor.items.get(cast.feature.id) !== cast.feature || config.spell?.slot !== cast.slot ||
        slotLevel(actor, config) !== cast.level || (cast.manual && !armed.has(cast.feature.uuid)) ||
        updates.actor.system?.spells?.[cast.slot]?.value !== actor.system.spells[cast.slot].value - 1 ||
        (cast.choice === "inexorable" && !config.concentration?.begin && !workflow.deferredConcentration)) {
        stale();
        return false;
    }
    if (cast.choice === "inexorable") concentrating.set(activity, cast);
});

Hooks.on("dnd5e.beginConcentrating", (_actor, _item, effect, activity) => {
    let cast = concentrating.get(activity);
    if (cast) cast.effectId = effect.id;
});

async function animate(workflow, {choice, feature}) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !workflow.token || !itemUtils.getConfig(feature, "playAnimation")) return;
        let file = itemUtils.getConfig(feature, choice + "Animation")?.trim();
        let opacity = Math.clamp(Number(itemUtils.getConfig(feature, "animationOpacity")) / 100, 0, 1);
        if (!opacity || !file || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
        let sequence = new Sequence();
        let effect = sequence.effect().file(file).atLocation(workflow.token).scaleToObject(1.8)
            .opacity(opacity).duration(1900).fadeIn(120).fadeOut(450);
        let card = workflow.chatCard;
        if (card.whisper?.length) effect.forUsers([...new Set([...card.whisper, ...(!card.blind ? [game.user.id] : [])])]);
        await sequence.play();
    } catch (error) {
        console.warn("Forbidden Magic animation unavailable.", error);
    }
}

async function pay(workflow, cast) {
    let {actor, chatCard, item} = workflow;
    if (cast.choice === "excessive") {
        let force = new Set(["force"]);
        await actor.applyDamage([{type: "force", value: 2 * cast.level, properties: new Set()}],
            {ignore: {resistance: force, immunity: force}});
    } else if (cast.choice === "inexorable") {
        let id = cast.effectId ?? chatCard.system?.concentration ?? chatCard.getFlag("dnd5e", "use.concentrationId");
        let effect = actor.effects.get(id);
        if (!effect || !actor.concentration.effects.has(effect)) throw new Error("No concentration effect for this casting.");
        await effect.setFlag(moduleId, "inexorable", true);
    } else {
        let amount = 4 * cast.level;
        let effect = await chrisPremades.utils.effectUtils.createEffect(actor, {
            name: "Pyrrhic (−" + amount + " maximum HP)", img: artwork.pyrrhic, origin: cast.feature.uuid,
            changes: [{key: "system.attributes.hp.tempmax", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: String(-amount), priority: 20}],
            flags: {dae: {showIcon: true, stackable: "multi", specialDuration: ["longRest"]}}
        }, {animate: false});
        if (!effect) throw new Error("Maximum HP reduction failed.");
        pyrrhic.add(workflow);
        // CPR clones this casting's spell for each indexed ray, including ray zero.
        if (item !== actor.items.get(item.id)) (item._source.flags[moduleId] ??= {}).pyrrhicCast = cast.feature.uuid;
    }
    void animate(workflow, cast);
}

Hooks.on("midi-qol.premades.postPreambleComplete", async workflow => {
    let cast = casts.get(workflow);
    if (!cast || cast.started || !workflow.itemUseComplete || workflow.aborted) return;
    if (cast.normal) {
        armed.delete(cast.feature.uuid);
        return;
    }
    if (!cast.choice) return;
    let consumed = workflow.chatCard?.getFlag("dnd5e", "use.consumed");
    if (!consumed?.actor?.some(entry => entry.keyPath === "system.spells." + cast.slot + ".value" && entry.delta === -1)) return;
    cast.started = true;
    armed.delete(cast.feature.uuid);
    try {
        await pay(workflow, cast);
        cast.committed = true;
    } catch (error) {
        console.error("Forbidden Magic", error);
        ui.notifications.error("Forbidden Magic could not apply " + cast.choice + " to " + workflow.item.name + ". Check the caster before continuing.");
    }
});

function critical(workflow) {
    if (workflow.aborted || !pyrrhic.has(workflow) || !workflow.attackRoll) return;
    let tracker = workflow.attackRollModifierTracker;
    tracker.fumble.setOverride(false, identifier, "Pyrrhic");
    tracker.critical.setOverride(true, identifier, "Pyrrhic");
    return true;
}

Hooks.on("midi-qol.preCheckHits", critical);
for (let pass of ["hitsChecked", "premades.postAttackRollComplete"]) {
    Hooks.on("midi-qol." + pass, workflow => {
        if (!critical(workflow)) return;
        workflow.hitTargets = new Set(workflow.targets);
        workflow.hitTargetsEC = new Set();
    });
}

// Run before Midi's ready-time HP listener. Condition changes and voluntary dismissal use separate paths.
Hooks.on("preUpdateActor", (actor, changes, options) => {
    let hp = changes.system?.attributes?.hp;
    if (!hp || !(hp.value < actor.system.attributes.hp.value || hp.temp < actor.system.attributes.hp.temp)) return;
    let effects = [...actor.concentration.effects].filter(effect => effect.active);
    if (effects.length && effects.every(effect => effect.flags[moduleId]?.inexorable)) (options.dnd5e ??= {}).concentrationCheck = false;
});

Hooks.on("deleteActiveEffect", (effect, options, userId) => {
    if (!effect.flags[moduleId]?.inexorable || options.isUndo || ended.has(effect)) return;
    let actor = effect.parent;
    if (actor?.documentName !== "Actor" || (game.users.activeGM?.id ?? userId) !== game.user.id) return;
    ended.add(effect);
    if (!queues.has(actor)) queues.set(actor, new foundry.utils.Semaphore(1));
    return queues.get(actor).add(async () => {
        let level = Math.min(CONFIG.DND5E.conditionTypes.exhaustion.levels, actor.system.attributes.exhaustion + 1);
        await actor.update({"system.attributes.exhaustion": level});
    });
});
