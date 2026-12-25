import {pointsLine} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {castId, managed} from "../../spells/counterspell-data.mjs?mmm=4f20b322f76d35425579";
import {prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=4f20b322f76d35425579";
import {addMetamagicCost, canChooseMetamagic, refundRejectedCast, reservedDistantPoint} from "./metamagic-options.mjs?mmm=4f20b322f76d35425579";
import "./metamagic-cast-card.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let option = "mmmQuickenedSpell";
let plans = new WeakMap();
let splitAttacks = new WeakMap();
let queues = new WeakMap();
let costs = new WeakMap();

function turnOf(workflow) {
    let combat = workflow.token?.combatant?.parent ?? game.combat;
    if (!combat?.started || !workflow.actor.inCombat) return undefined;
    if (combat.combatant?.actor?.uuid !== workflow.actor.uuid) return null;
    return [combat.uuid, combat.round, combat.combatant.id, combat.turn].join("/");
}

function spellLevel(item) {
    return item.type === "spell" ? item.system.level : item.flags?.dnd5e?.spellLevel?.value;
}

function pointPool(feature, workflow) {
    if (prepaid(feature)) return feature;
    let cost = feature.system.activities.get("utilityMeQSclass")?.consumption.targets[0];
    if (cost?.type !== "itemUses") return;
    let pool = feature.actor.items.get(cost.target);
    if (pool?.system.uses?.value >= 2 + reservedDistantPoint(workflow)) return pool;
}

export function accelerate(activity) {
    Object.assign(activity.activation, {override: true, type: "bonus", value: 1});
    activity.labels.activation = "1 " + CONFIG.DND5E.activityActivationTypes.bonus.label;
    if (activity.item.system.activation) {
        Object.assign(activity.item.system.activation, {type: "bonus", value: 1});
        activity.item.labels.activation = activity.labels.activation;
    }
}

async function prompt(feature, spell, kind, turn, canQuicken = false) {
    let later = kind === "later", prior = kind === "prior" || kind === "confirmPrior";
    let content = document.createElement("div");
    let note = later ? "You already used Quickened Spell this turn. Casting another Level 1+ spell goes against its restriction."
        : prior ? "You already cast a Level 1+ spell this turn. Quickening this spell would override that restriction."
        : "After you quicken this spell, you can cast only cantrips for the rest of this turn.";
    content.innerHTML = `<section class="quickened-panel">${pointsLine(feature.actor, feature)}<strong>${foundry.utils.escapeHTML(spell)}</strong>
        ${later ? "" : '<div class="quickened-tempo"><span>1 action</span><i class="fa-solid fa-bolt-lightning" aria-hidden="true"></i><b>1 bonus action</b></div>'}
        <p class="${prior || later ? "quickened-warning" : ""}">${note}</p>
        ${turn === undefined ? "<small>Outside initiative, track this turn at the table.</small>" : ""}</section>`;
    let buttons = later ? [{action: "cancel", label: "Cancel", default: true}, {action: "override", label: "Cast anyway"}]
        : [{action: kind === "confirmPrior" ? "cancel" : "normal", label: kind === "confirmPrior" ? "Cancel" : "Cast normally", default: true}];
    if (!later || canQuicken) buttons.push({action: "quicken", label: (prior || later ? "Quicken anyway" : "Quicken") + " · 2 Sorcery Points"});
    return foundry.applications.api.DialogV2.wait({window: {title: later ? "Quickened Spell · Casting restriction" : "Quickened Spell",
        icon: "fa-solid fa-bolt-lightning"}, classes: ["mmm-quickened-dialog"], position: {width: 450}, modal: false, rejectClose: false, content,
        buttons});
}

async function prepare({activity, config, message, trigger: {entity: feature}}) {
    let workflow = config.workflow, options = workflow.workflowOptions;
    let level = spellLevel(activity.item);
    if (level == null || activity.type === "cast" || workflow.aborted || plans.has(workflow) ||
        options.isOverTime || options.isTriggered || options.triggeringWorkflowId || options["chris-premades"]?.multiWorkflowAttack !== undefined ||
        activity.isOverTimeFlag) return;
    if (options[managed]) {
        if (activity.id !== castId) return;
    } else if (activity.midiProperties?.automationOnly || chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)) return;

    let checks = config.midiOptions?.proceedChecks;
    let split = activity.type === "attack" && options.targetConfirmation === "never" && config.midiOptions?.targetsToUse?.size === 1;
    let previous = split && splitAttacks.get(message);
    if (previous && previous.uuid === activity.uuid && checks?.checkReaction === false && checks.checkBonusAction === false) {
        if (!config.sequenceId) splitAttacks.delete(message);
        if (previous.quickened) {
            accelerate(activity);
            workflow.workflowOptions = {...options, [option]: true};
            plans.set(workflow, {...previous, followup: true});
        }
        return;
    }

    let turn = turnOf(workflow);
    if (turn === null) return;
    let plan = {feature, turn, level, uuid: activity.uuid, quickened: false};
    plans.set(workflow, plan);
    if (split && config.sequenceId) splitAttacks.set(message, plan);
    let history = feature.flags[moduleId];
    let eligible = !options[managed] && activity.effectiveActivationType === "action" && Number(activity.activation.value ?? 1) === 1 &&
        !options.castUsesReaction && !options.isReaction && !options.castUsesBonusAction &&
        canChooseMetamagic(workflow, option) && !!pointPool(feature, workflow);
    let picked = selected(workflow, "Quickened");
    if (picked === false) eligible = false;
    let alreadyQuickened = turn && history?.quickenedTurn === turn;
    let prior = turn && history?.leveledTurn === turn;
    if (alreadyQuickened && level > 0) {
        let choice = eligible && picked?.override ? "quicken" : await prompt(feature, activity.item.name, "later", turn, eligible);
        if (choice !== "override" && choice !== "quicken") return true;
        plan.allowedLater = turn;
        if (choice === "override") return;
    } else {
        if (!eligible || (!picked && await prompt(feature, activity.item.name, prior && !alreadyQuickened ? "prior" : "offer", turn) !== "quicken")) return;
        if (prior && alreadyQuickened && !picked?.override && await prompt(feature, activity.item.name, "prior", turn) !== "quicken") return;
    }
    if (workflow.aborted || turnOf(workflow) !== turn || workflow.actor.items.get(feature.id) !== feature ||
        !canChooseMetamagic(workflow, option) || !pointPool(feature, workflow)) {
        ui.notifications.warn("Quickened Spell availability changed. Start the cast again.");
        return true;
    }
    plan.quickened = true;
    if (prior) plan.allowedPrior = turn;
    workflow.workflowOptions = {...options, [option]: true};
    accelerate(activity);
    // An item-granted spell has already passed its Cast activity's action check.
    if (checks?.checkBonusAction === false && Object.hasOwn(options, "castUsesBonusAction")) checks.checkBonusAction = true;
}

async function consumeCast(activity, config, message, consume, plan) {
    let workflow = config.workflow, turn = turnOf(workflow);
    let {feature, quickened, level} = plan;
    if (workflow.aborted || (quickened && (turn !== plan.turn || workflow.actor.items.get(feature.id) !== feature))) {
        ui.notifications.warn("The casting turn or Quickened Spell feature changed. Start the cast again.");
        return false;
    }
    let history = feature.flags[moduleId];
    if (turn && level > 0 && history?.quickenedTurn === turn && plan.allowedLater !== turn) {
        if (await prompt(feature, activity.item.name, "later", turn) !== "override") return false;
    }
    if (turn && quickened && history?.leveledTurn === turn && plan.allowedPrior !== turn) {
        if (await prompt(feature, activity.item.name, "confirmPrior", turn) !== "quicken") return false;
    }
    if (workflow.aborted || turnOf(workflow) !== turn) return false;
    plan.turn = turn;
    if (quickened) {
        if (!canChooseMetamagic(workflow, option, {alreadySelected: true})) {
            ui.notifications.warn("Your Metamagic allowance changed. Start the cast again to choose an option.");
            return false;
        }
        let pool = pointPool(feature, workflow);
        if (!pool) {
            ui.notifications.warn("This casting needs 2 Sorcery Points for Quickened Spell.");
            return false;
        }
        if (!prepaid(pool)) costs.set(config, pool);
    }
    let previous = message.data?.flags?.dnd5e?.use?.consumed;
    try {
        let result = await consume(config, message);
        if (result === false) await refundRejectedCast(activity, message, previous);
        return result;
    } finally {
        costs.delete(config);
    }
}

Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    let plan = plans.get(config.workflow);
    if (!plan || plan.uuid !== activity.uuid) return;
    if (plan.quickened) accelerate(activity);
    if (plan.followup || plan.prepared === activity || (!plan.quickened && !(plan.turn && plan.level > 0))) return;
    plan.prepared = activity;
    let scale = activity._prepareUsageScaling.bind(activity);
    activity._prepareUsageScaling = async (usage, message, item) => {
        await scale(usage, message, item);
        let scaled = item.system.activities.get(activity.id);
        if (plan.quickened) accelerate(scaled);
        let consume = scaled.consume.bind(scaled);
        scaled.consume = (cast, card) => {
            scaled.consume = consume;
            if (!queues.has(item.actor)) queues.set(item.actor, new foundry.utils.Semaphore(1));
            return queues.get(item.actor).add(consumeCast, scaled, cast, card, consume, plan);
        };
    };
});

Hooks.on("dnd5e.preActivityConsumption", (activity, config, message) => {
    let plan = plans.get(config.workflow);
    if (!plan?.quickened || plan.uuid !== activity.uuid) return;
    accelerate(activity);
    foundry.utils.setProperty(message, "data.flags." + moduleId + ".quickenedActivity", activity.id);
});

Hooks.on("dnd5e.activityConsumption", (_activity, config, _message, updates) => {
    let pool = costs.get(config);
    if (pool && !addMetamagicCost(updates, pool, 2, reservedDistantPoint(config.workflow))) {
        ui.notifications.warn("This casting needs 2 more Sorcery Points for Quickened Spell.");
        return false;
    }
});

Hooks.on("midi-qol.premades.preStart", async workflow => {
    let plan = plans.get(workflow);
    if (!plan || plan.followup || !plan.turn || !workflow.itemUseComplete || workflow.aborted || turnOf(workflow) !== plan.turn) return;
    let changes = {}, flags = plan.feature.flags[moduleId];
    if (plan.quickened && flags?.quickenedTurn !== plan.turn) changes["flags." + moduleId + ".quickenedTurn"] = plan.turn;
    if (plan.level > 0 && flags?.leveledTurn !== plan.turn) changes["flags." + moduleId + ".leveledTurn"] = plan.turn;
    if (Object.keys(changes).length && workflow.actor.items.has(plan.feature.id)) await plan.feature.update(changes);
});

registerMetamagic({identifier: "metamagicQuickenedSpell", name: "Metamagic: Quickened Spell", version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: 20, macro: prepare}]}}, ({activity, config, trigger: {entity}}) => {
    let w = config.workflow, o = w.workflowOptions, turn = turnOf(w);
    if (turn !== null && activity.effectiveActivationType === "action" && Number(activity.activation.value ?? 1) === 1 && !o.castUsesReaction && !o.isReaction && !o.castUsesBonusAction && pointPool(entity, w)) {
        let history = entity.flags[moduleId];
        let restricted = turn && (history?.leveledTurn === turn || (spellLevel(activity.item) > 0 && history?.quickenedTurn === turn));
        return {override: !!restricted, detail: restricted ? "Quickening this spell would override this turn’s casting restriction." : "Use a Bonus Action. Only cantrips may follow this turn."};
    }
});
