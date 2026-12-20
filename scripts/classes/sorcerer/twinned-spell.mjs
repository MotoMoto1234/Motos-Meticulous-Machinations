import {pointsLine} from "./metamagic-preferences.mjs?mmm=c2c558221e75cd487e16";
import {configureCasting, prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=c2c558221e75cd487e16";
import {addMetamagicCost, canChooseMetamagic, refundRejectedCast, reservedDistantPoint} from "./metamagic-options.mjs?mmm=c2c558221e75cd487e16";
import {twinnedTargetChanges} from "./metamagic-cast-card.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let option = "mmmTwinnedSpell";
let configurationsPreviewed = new WeakSet();
let offered = new WeakSet();
let plans = new WeakMap();
let costs = new WeakMap();
let spending = new WeakMap();
let modernSpells = new Set(["animal-friendship", "bane", "banishment", "bless", "blindness-deafness", "charm-monster",
    "charm-person", "command", "enhance-ability", "etherealness", "fly", "freedom-of-movement", "gaseous-form",
    "heroism", "hideous-laughter", "tashas-hideous-laughter", "hold-monster", "hold-person", "invisibility", "jump",
    "longstrider", "spider-climb"]);
let creatureTypes = new Set(["creature", "ally", "enemy", "willing"]);

export function targetScaling(activity) {
    let item = activity.item, system = item.system;
    let target = activity._source.target.override ? activity._source.target : item._source.system.target;
    if (!target || target.template?.type || !["save", "heal", "utility", "damage", "attack"].includes(activity.type)) return;
    let id = system.identifier, known = system.source.rules === "2024" && modernSpells.has(id);
    let type = target.affects?.type;
    if (!type && known) type = "creature";
    if (!creatureTypes.has(type)) return;
    let formula = String(target.affects?.count ?? "");
    let text = (system.description?.value ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|\s+/g, " ");
    let perLevel = /(?:target|affect) (?:one|an) additional (?:willing |hostile )?(?:creature|humanoid|beast) for each (?:spell )?slot level above (\d)/i.exec(text);
    if (formula.includes("@item.level")) {
        if (!known && !perLevel && (["attack", "damage"].includes(activity.type) || /\b(?:rays?|beams?|darts?|projectiles?)\b/i.test(text))) return;
        let data = activity.getRollData({deterministic: true});
        return {type, count: level => dnd5e.utils.simplifyBonus(formula, {...data, item: {...data.item, level}})};
    }
    if (!known && (!perLevel || Number(perLevel[1]) !== system.level || !/^[1-9]\d*$/.test(formula))) return;
    let base = known ? (["bane", "bless"].includes(id) ? 3 : 1) : Number(formula);
    let step = id === "etherealness" ? 3 : 1;
    return {type, count: level => base + (level - system.level) * step};
}

function pointPool(feature, workflow) {
    if (prepaid(feature)) return feature;
    let target = feature.system.activities.get("utilityMeTSclass")?.consumption.targets[0];
    if (target?.type !== "itemUses" || workflow.actor.items.get(feature.id) !== feature) return;
    let pool = workflow.actor.items.get(target.target);
    if (!pool && target.target === "sorcery-points") pool = workflow.actor.itemTypes.feat.find(item => item.system.identifier === target.target);
    let options = workflow.workflowOptions;
    let reserve = reservedDistantPoint(workflow) + (options.mmmQuickenedSpell ? 2 : 0) + (options.mmmSubtleSpell ? 1 : 0)
        + (options.mmmTransmutedSpell ? 1 : 0);
    if (pool?.system.uses.value >= reserve + 1) return pool;
}

function castLevel(activity, config) {
    let fixed = activity.item.getFlag("dnd5e", "spellLevel");
    let slot = config.spell?.slot;
    let linkedLevel = config.cause && /^spell[1-9]$/.test(slot) ? Number(slot.slice(5)) : undefined;
    return Number(fixed?.value ?? activity.actor.system.spells?.[slot]?.level ?? linkedLevel ?? (activity.item.system.level + Number(config.scaling || 0)));
}

async function ask(activity, level, normal, count, feature) {
    let item = activity.item;
    let spec = {window: {title: "Twinned Spell", icon: "fa-solid fa-code-branch"}, classes: ["mmm-twinned-dialog"],
        position: {width: 440}, modal: false, rejectClose: false,
        content: `<section>${pointsLine(activity.actor, feature)}<strong>${foundry.utils.escapeHTML(item.name)}</strong><p>Cast at effective level <b>${level + 1}</b> for 1 Sorcery Point. Your level ${level} casting pays its usual cost.</p></section>`,
        buttons: [{action: "normal", label: `Cast normally · up to ${normal}`, default: true},
            {action: "twin", label: `Twin · up to ${count} creatures`}]};
    let owner = game.user.isGM && chrisPremades.utils.socketUtils.firstOwner(item.actor, true);
    let Dialog = foundry.applications.api.DialogV2;
    return owner && owner !== game.user.id ? Dialog.query(owner, "wait", spec) : Dialog.wait(spec);
}

async function prepare({activity, config, dialog, trigger: {entity: feature}}) {
    let workflow = config.workflow, item = activity.item, options = workflow.workflowOptions;
    let picked = selected(workflow, "Twinned");
    if (picked === false && !configurationsPreviewed.has(workflow)) return;
    let splitAttack = activity.type === "attack" && options.targetConfirmation === "never" && config.midiOptions?.targetsToUse?.size === 1;
    if (item.type !== "spell" || !item.system.level || item.system.level >= 9 || item === workflow.actor.items.get(item.id) ||
        workflow.aborted || offered.has(workflow) || splitAttack || options.isTriggered || options.triggeringWorkflowId || options.isOverTime ||
        options["chris-premades"]?.multiWorkflowAttack !== undefined || activity.isOverTimeFlag || activity.midiProperties?.automationOnly ||
        chrisPremades.utils.workflowUtils.isSustainedRoll(workflow) ||
        (picked !== false && (!canChooseMetamagic(workflow, option) || !pointPool(feature, workflow)))) return;
    let targets = targetScaling(activity);
    if (!targets || !Array.from({length: 9 - item.system.level}, (_, i) => item.system.level + i)
        .some(level => targets.count(level + 1) > targets.count(level))) return;
    offered.add(workflow);
    let usage = await configureCasting({activity, config, dialog});
    if (!usage) return true;
    let level = castLevel(activity, usage);
    if (!Number.isInteger(level) || level < item.system.level || level > 9) return;
    let normal = targets.count(level), extra = targets.count(level + 1);
    if (!Number.isInteger(normal) || normal < 1 || !Number.isInteger(extra)) return;
    let choice = level < 9 && extra > normal ? (picked === undefined ? await ask(activity, level, normal, extra, feature) : picked ? "twin" : "normal") : "normal";
    if (!choice || workflow.aborted) return true;
    let twinned = choice === "twin";
    if (twinned && (!canChooseMetamagic(workflow, option) || !pointPool(feature, workflow))) {
        ui.notifications.warn("Twinned Spell is no longer available. Start the cast again.");
        return true;
    }
    let count = twinned ? extra : normal;
    plans.set(workflow, {uuid: activity.uuid, normal, count, type: targets.type, level, slot: usage.spell?.slot, feature, twinned});
    for (let [key, value] of Object.entries(twinnedTargetChanges(activity, count, targets.type))) {
        foundry.utils.setProperty(item._source, key, value);
    }
    Object.assign(activity.target.affects, {count, type: targets.type});
    if (!activity._source.target.override) Object.assign(item.system.target.affects, {count, type: targets.type});
    if (twinned) {
        workflow.workflowOptions = {...options, [option]: true};
        config.midiOptions ??= {};
        config.midiOptions.workflowOptions = {...config.midiOptions.workflowOptions, targetConfirmation: "always"};
    }
}

async function commit(activity, config, card, consume, plan) {
    let workflow = config.workflow, pool = pointPool(plan.feature, workflow);
    let paysSlot = !config.cause && activity.requiresSpellSlot && activity.consumption.spellSlot &&
        (config.consume === true || config.consume?.spellSlot);
    if (!pool || workflow.aborted || !canChooseMetamagic(workflow, option, {alreadySelected: true}) ||
        config.spell?.slot !== plan.slot || (paysSlot && !workflow.actor.system.spells[plan.slot]?.value) ||
        castLevel(activity, {...config, scaling: plan.paidScaling}) !== plan.level || workflow.targets.size > plan.count) {
        ui.notifications.warn("Twinned Spell's targets, casting level, or available points changed. Start the cast again.");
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

Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    let plan = plans.get(config.workflow);
    if (!plan || plan.uuid !== activity.uuid || plan.prepared === activity) return;
    plan.prepared = activity;
    let scale = activity._prepareUsageScaling.bind(activity);
    activity._prepareUsageScaling = async (usage, card, item) => {
        await scale(usage, card, item);
        plan.paidScaling = Number(usage.scaling || 0);
        if (plan.twinned) {
            usage.scaling = plan.level + 1 - item.system.level;
            item.actor._embeddedPreparation = true;
            try {
                item.updateSource({"flags.dnd5e.scaling": usage.scaling});
            } finally {
                delete item.actor._embeddedPreparation;
            }
            item.prepareFinalAttributes();
            foundry.utils.setProperty(card, "data.flags.dnd5e.scaling", usage.scaling);
            foundry.utils.setProperty(card, "data.flags.dnd5e.use.spellLevel", plan.level + 1);
        }
        foundry.utils.setProperty(card, "data.flags." + moduleId + ".twinnedSpell",
            {id: activity.id, count: plan.count, type: plan.type, scaling: Number(usage.scaling || 0)});
        if (!plan.twinned) return;
        let scaled = item.system.activities.get(activity.id);
        let updates = scaled._prepareUsageUpdates.bind(scaled);
        scaled._prepareUsageUpdates = (cast, ...args) => updates({...cast, scaling: plan.paidScaling}, ...args);
        let consume = scaled.consume.bind(scaled);
        scaled.consume = (cast, message) => {
            if (!spending.has(item.actor)) spending.set(item.actor, new foundry.utils.Semaphore(1));
            plan.payment ??= spending.get(item.actor).add(commit, scaled, cast, message, consume, plan);
            return plan.payment;
        };
    };
});

Hooks.on("dnd5e.activityConsumption", (_activity, config, _card, updates) => {
    let pool = costs.get(config);
    if (pool && !addMetamagicCost(updates, pool, 1, reservedDistantPoint(config.workflow))) {
        ui.notifications.warn("This casting needs one more Sorcery Point for Twinned Spell.");
        return false;
    }
});

async function animate(workflow, plan) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (workflow.targets.size <= plan.normal || !workflow.token || !globalThis.Sequence || !itemUtils.getConfig(plan.feature, "playAnimation")) return;
        let file = itemUtils.getConfig(plan.feature, "pairedArcAnimation")?.trim();
        let opacity = Math.clamp(Number(itemUtils.getConfig(plan.feature, "animationOpacity")) / 100, 0, 1);
        if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
        let targets = Array.from(workflow.targets);
        let added = targets.filter(token => !workflow.workflowOptions.preSelectedTargetUuids?.includes(token.document.uuid));
        let target = added.at(-1) ?? targets.at(-1);
        let start = workflow.token.center, dx = target.center.x - start.x, dy = target.center.y - start.y;
        let offset = canvas.grid.size * .18 / (Math.hypot(dx, dy) || 1);
        let sequence = new Sequence();
        for (let side of [-1, 1]) {
            let effect = sequence.effect().file(file).atLocation({x: start.x - side * dy * offset, y: start.y + side * dx * offset})
                .stretchTo(target).duration(650).opacity(opacity);
            let card = workflow.chatCard;
            if (card?.whisper.length) effect.forUsers([...new Set([...card.whisper, ...(!card.blind ? [game.user.id] : [])])]);
        }
        await sequence.play();
    } catch (error) {
        console.warn("Twinned Spell animation could not play.", error);
    }
}

Hooks.on("midi-qol.premades.preStart", workflow => {
    let plan = plans.get(workflow);
    if (!plan?.paid || plan.animated || workflow.aborted || !workflow.itemUseComplete) return;
    plan.animated = true;
    void animate(workflow, plan);
});

registerMetamagic({identifier: "metamagicTwinnedSpell", name: "Metamagic: Twinned Spell", version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: 35, macro: prepare}]}}, async context => {
    let {activity, config, trigger: {entity}} = context, w = config.workflow;
    if (activity.item.type !== "spell" || !activity.item.system.level || activity.item.system.level >= 9 || !pointPool(entity, w) || (activity.type === "attack" && w.workflowOptions.targetConfirmation === "never" && config.midiOptions?.targetsToUse?.size === 1)) return;
    let scaling = targetScaling(activity);
    if (!scaling) return;
    let usage = await configureCasting(context);
    if (!usage) return {cancel: true};
    configurationsPreviewed.add(w);
    let level = castLevel(activity, usage), before = scaling.count(level), after = scaling.count(level + 1);
    if (level < 9 && before >= 1 && after > before) return {detail: `Effective level ${level + 1} · up to ${after} creatures (normally ${before}).`};
});
