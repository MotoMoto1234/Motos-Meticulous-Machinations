import {pointsLine} from "./metamagic-preferences.mjs?mmm=c2c558221e75cd487e16";
import {configureCasting, prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=c2c558221e75cd487e16";
import {extendMatchingEffect} from "./metamagic-cast-card.mjs?mmm=c2c558221e75cd487e16";
import {addMetamagicCost, canChooseMetamagic, refundRejectedCast, reservedDistantPoint} from "./metamagic-options.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let pending = new WeakMap();
let spending = new WeakMap();
let costs = new WeakMap();
let concentrations = new WeakSet();

function pointPool(feature, workflow) {
    if (prepaid(feature)) return feature;
    let target = feature?.system.activities.get("utilityMeESclass")?.consumption.targets[0];
    if (target?.type !== "itemUses") return;
    let pool = feature.actor?.items.get(target.target);
    let quickened = workflow.workflowOptions.mmmQuickenedSpell ? 2 : 0;
    let subtle = workflow.workflowOptions.mmmSubtleSpell ? 1 : 0;
    let transmuted = workflow.workflowOptions.mmmTransmutedSpell ? 1 : 0;
    let twinned = workflow.workflowOptions.mmmTwinnedSpell ? 1 : 0;
    if (pool?.system.uses.value >= 1 + quickened + subtle + transmuted + twinned + reservedDistantPoint(workflow)) return pool;
}

function prepare({activity, config, trigger: {entity: feature}}) {
    let w = config.workflow, options = w.workflowOptions;
    if (activity.item.type !== "spell" || activity.type === "cast" || w.aborted || !canChooseMetamagic(w, "mmmExtendedSpell") ||
        options.isTriggered || options.isOverTime || activity.isOverTimeFlag ||
        options["chris-premades"]?.multiWorkflowAttack !== undefined || activity.midiProperties?.automationOnly ||
        chrisPremades.utils.workflowUtils.isSustainedRoll(w) || !pointPool(feature, w)) return;
    if (selected(w, "Extended") !== false) pending.set(w, feature);
}

export function durationPlan(activity) {
    let {value, units, concentration} = activity.duration;
    let scale = CONFIG.DND5E.timeUnits[units]?.conversion * 60;
    let original = Number(value) * scale;
    if (!Number.isFinite(original) || original < 60 || (original >= 86400 && !concentration)) return;
    let seconds = Math.max(original, Math.min(86400, original * 2));
    return {id: activity.id, activityUuid: activity.uuid, original, seconds, units, value: seconds / scale};
}

async function ask(activity, feature, plan) {
    let escape = foundry.utils.escapeHTML;
    let time = value => escape(dnd5e.utils.formatTime(value, plan.units, {maximumFractionDigits: 3}));
    let gain = plan.seconds > plan.original;
    let note = "";
    if (activity.duration.concentration) {
        note = MidiQOL.configSettings().doConcentrationCheck === "item"
            ? "Advantage on saves to maintain this spell."
            : "Advantage on saves to maintain this spell. Select advantage manually in this roll mode.";
    }
    let content = document.createElement("div");
    content.innerHTML = `<section class="extended-panel">${pointsLine(feature.actor, feature)}<strong>${escape(activity.item.name)}</strong>
        <div class="duration-glass"><div><small>Normal duration</small><b>${time(activity.duration.value)}</b></div>
        <i class="fa-solid fa-hourglass-half" aria-hidden="true"></i>
        <div><small>${gain ? "Extended duration" : "Duration unchanged"}</small><b>${time(plan.value)}</b></div></div>
        ${note ? `<p><i class="fa-solid fa-brain" aria-hidden="true"></i> ${note}</p>` : ""}</section>`;
    return foundry.applications.api.DialogV2.wait({window: {title: feature.name, icon: "fa-solid fa-hourglass-half"},
        classes: ["mmm-extended-dialog"], position: {width: 450}, modal: false, rejectClose: false, content,
        buttons: [{action: "normal", label: "Cast normally", default: true},
            {action: "extend", label: gain ? "Extend · 1 Sorcery Point" : "Gain advantage · 1 Sorcery Point"}]});
}

async function commit(activity, config, message, consume, plan, feature) {
    let workflow = config.workflow;
    let pool = pointPool(feature, workflow);
    if (workflow.aborted || !pool || !canChooseMetamagic(workflow, "mmmExtendedSpell") || workflow.actor.items.get(feature.id) !== feature) {
        ui.notifications.warn("Extended Spell is no longer available. Cast again to choose your duration.");
        return false;
    }
    if (!prepaid(pool)) costs.set(config, pool);
    try {
        let previous = message.data?.flags?.dnd5e?.use?.consumed;
        let result = await consume(config, message);
        if (result === false) {
            await refundRejectedCast(activity, message, previous);
            return false;
        }
        if (plan.seconds > plan.original) {
            for (let [duration, labels] of [[activity.duration, activity.labels], [activity.item.system.duration, activity.item.labels]]) {
                Object.assign(duration, {value: plan.value, units: plan.units});
                labels.duration = dnd5e.utils.formatTime(plan.value, plan.units);
                labels.concentrationDuration = activity.duration.concentration
                    ? game.i18n.format("DND5E.ConcentrationDuration", {duration: labels.duration}) : labels.duration;
            }
            for (let effect of activity.item.effects) extendMatchingEffect(effect, plan);
        }
        if (activity.duration.concentration) concentrations.add(activity);
        workflow.workflowOptions = {...workflow.workflowOptions, mmmExtendedSpell: true};
        foundry.utils.setProperty(message, "data.flags." + moduleId + ".extendedSpell", plan);
        return result;
    } finally {
        costs.delete(config);
    }
}

// The system can replace the activity when the slot dialog scales its transient item.
Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    let feature = pending.get(config.workflow);
    if (!feature || activity.uuid !== config.workflow.activity.uuid) return;
    pending.delete(config.workflow);
    let scale = activity._prepareUsageScaling.bind(activity);
    activity._prepareUsageScaling = async (usage, message, item) => {
        await scale(usage, message, item);
        let scaled = item.system.activities.get(activity.id);
        let plan = durationPlan(scaled);
        if (!plan || !pointPool(feature, usage.workflow) || usage.workflow.aborted || !canChooseMetamagic(usage.workflow, "mmmExtendedSpell")) return;
        if (!selected(usage.workflow, "Extended") && await ask(scaled, feature, plan) !== "extend") return;
        let consume = scaled.consume.bind(scaled);
        scaled.consume = (cast, card) => {
            scaled.consume = consume;
            if (!spending.has(item.actor)) spending.set(item.actor, new foundry.utils.Semaphore(1));
            return spending.get(item.actor).add(commit, scaled, cast, card, consume, plan, feature);
        };
    };
});

// Include the point in the same native update and refund record as the spell slot.
Hooks.on("dnd5e.activityConsumption", (_activity, config, _message, updates) => {
    let pool = costs.get(config);
    if (!pool) return;
    if (!addMetamagicCost(updates, pool, 1, reservedDistantPoint(config.workflow))) {
        ui.notifications.warn("This cast needs one more Sorcery Point for Extended Spell.");
        return false;
    }
});

Hooks.on("dnd5e.preBeginConcentrating", (_actor, _item, data, activity) => {
    if (!concentrations.has(activity)) return;
    (data.changes ??= []).push({key: "flags.midi-qol.advantage.concentration",
        mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: "1", priority: 20});
});

Hooks.on("midi-qol.premades.preApplyDynamicEffects", workflow => {
    let plan = workflow.chatCard?.getFlag(moduleId, "extendedSpell");
    if (plan && plan.seconds > plan.original) workflow.castData = {...workflow.castData, mmmExtendedSpell: plan};
});

// DAE resolves explicit effect durations from the owned item's UUID, also on the GM client.
Hooks.on("preCreateActiveEffect", effect => {
    let plan = effect.flags?.["midi-qol"]?.castData?.mmmExtendedSpell;
    if (!plan || effect.flags.dae?.activity !== plan.activityUuid) return;
    extendMatchingEffect(effect, plan);
});

registerMetamagic({identifier: "metamagicExtendedSpell", name: "Metamagic: Extended Spell", version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: 30, macro: prepare}]}}, async context => {
    let {activity, config, trigger: {entity}} = context;
    if (!pointPool(entity, config.workflow) || !durationPlan(activity)) return;
    let usage = await configureCasting(context);
    if (!usage) return {cancel: true};
    let scaling = activity.actor.system.spells?.[usage.spell?.slot]?.level - activity.item.system.level;
    let scaled = scaling > 0 ? activity.item.clone({"flags.dnd5e.scaling": scaling}, {keepId: true}).system.activities.get(activity.id) : activity;
    let plan = durationPlan(scaled);
    if (plan) return {detail: "Duration " + dnd5e.utils.formatTime(plan.value, plan.units) + (scaled.duration.concentration ? " · Advantage on concentration saves." : ".")};
});
