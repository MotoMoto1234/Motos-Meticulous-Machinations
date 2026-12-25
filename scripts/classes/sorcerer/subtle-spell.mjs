import {pointsLine} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=4f20b322f76d35425579";
import {castId, managed} from "../../spells/counterspell-data.mjs?mmm=4f20b322f76d35425579";
import {addMetamagicCost, canChooseMetamagic, refundRejectedCast, reservedDistantPoint} from "./metamagic-options.mjs?mmm=4f20b322f76d35425579";

let option = "mmmSubtleSpell";
let plans = new WeakMap();
let splitAttacks = new WeakMap();
let spending = new WeakMap();
let names = {vocal: "Verbal", somatic: "Somatic", material: "Material"};

function pointPool(feature, workflow) {
    if (prepaid(feature)) return feature;
    let cost = feature.system.activities.get("utilityMeSSclass")?.consumption.targets[0];
    if (cost?.type !== "itemUses") return;
    let pool = workflow.actor.items.get(cost.target);
    if (!pool && cost.target === "sorcery-points") {
        pool = workflow.actor.itemTypes.feat.find(item => item.system.identifier === cost.target);
    }
    let quickened = workflow.workflowOptions.mmmQuickenedSpell ? 2 : 0;
    if (pool?.system.uses.value >= 1 + quickened + reservedDistantPoint(workflow)) return pool;
}

function removable(item) {
    let material = item.system.materials;
    return Object.keys(names).filter(key => item.system.properties.has(key) &&
        (key !== "material" || (!material.cost && !material.consumed)));
}

function conceal(item, removed) {
    for (let key of removed) item.system.properties.delete(key);
    // Midi and dnd5e clone this transient item again. Preserve the change without resetting other prepared activities.
    item._source.system.properties = item._source.system.properties.filter(key => !removed.includes(key));
}

async function ask(item, removed, owner, feature) {
    let escape = foundry.utils.escapeHTML;
    let material = item.system.materials;
    let required = item.system.properties.has("material") && !removed.includes("material");
    let detail = required ? [material.value, material.cost > 0 ? material.cost + " gp" : "", material.consumed ? "consumed" : ""].filter(Boolean).join(" · ") : "";
    let rows = Object.keys(names).filter(key => item.system.properties.has(key)).map(key =>
        `<li><span>${names[key]}</span><b>${removed.includes(key) ? "Concealed" : "Still required"}</b></li>`).join("");
    let content = `<section>${pointsLine(item.actor, feature)}<strong>${escape(item.name)}</strong><ul>${rows}</ul><p>${required
        ? "The material can still reveal this casting. " + escape(detail) : "The casting has no perceptible components."}</p></section>`;
    let dialog = {window: {title: "Subtle Spell", icon: "fa-solid fa-eye-slash"}, classes: ["mmm-subtle-dialog"],
        modal: false, rejectClose: false, position: {width: 420}, content, buttons: [
            {action: "normal", label: "Cast normally", default: true}, {action: "conceal", label: "Cast subtly · 1 Sorcery Point"}
        ]};
    let Dialog = foundry.applications.api.DialogV2;
    return owner && owner !== game.user.id ? Dialog.query(owner, "wait", dialog) : Dialog.wait(dialog);
}

async function prepare({activity, config, message, trigger: {entity: feature}}) {
    let workflow = config.workflow, options = workflow.workflowOptions, item = activity.item;
    let counter = options[managed] && activity.id === castId;
    if (item.type !== "spell" || item === workflow.actor.items.get(item.id) || activity.type === "cast" ||
        workflow.aborted || plans.has(workflow) || options.isOverTime || activity.isOverTimeFlag ||
        options.isTriggered || options.triggeringWorkflowId || options["chris-premades"]?.multiWorkflowAttack !== undefined ||
        (!counter && (options[managed] || activity.midiProperties?.automationOnly || chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)))) return;
    let split = activity.type === "attack" && options.targetConfirmation === "never" && config.midiOptions?.targetsToUse?.size === 1;
    let prior = split && splitAttacks.get(message);
    let checks = config.midiOptions?.proceedChecks;
    if (prior?.uuid === activity.uuid && checks?.checkReaction === false && checks.checkBonusAction === false) {
        plans.set(workflow, {uuid: activity.uuid});
        if (!config.sequenceId) splitAttacks.delete(message);
        if (prior.removed) {
            conceal(item, prior.removed);
            workflow.workflowOptions = {...options, [option]: true};
        }
        return;
    }
    let plan = {uuid: activity.uuid, feature};
    plans.set(workflow, plan);
    if (split && config.sequenceId) splitAttacks.set(message, plan);
    if (!canChooseMetamagic(workflow, option) || !pointPool(feature, workflow)) return;
    let removed = removable(item);
    if (!removed.length) return;
    let owner = counter && game.user.isGM && chrisPremades.utils.socketUtils.firstOwner(workflow.actor, true);
    let picked = counter ? undefined : selected(workflow, "Subtle");
    if (picked === false || (!picked && await ask(item, removed, owner, feature) !== "conceal")) return;
    if (workflow.aborted || !pointPool(feature, workflow) || !canChooseMetamagic(workflow, option) ||
        workflow.actor.items.get(feature.id) !== feature) {
        ui.notifications.warn("Subtle Spell is no longer available. Start the cast again.");
        return true;
    }
    conceal(item, removed);
    plan.removed = removed;
    workflow.workflowOptions = {...workflow.workflowOptions, [option]: true};
}

Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    let plan = plans.get(config.workflow);
    if (!plan?.removed || plan.uuid !== activity.uuid || plan.prepared === activity) return;
    plan.prepared = activity;
    let scale = activity._prepareUsageScaling.bind(activity);
    activity._prepareUsageScaling = async (usage, message, item) => {
        await scale(usage, message, item);
        let scaled = item.system.activities.get(activity.id);
        let consume = scaled.consume.bind(scaled);
        scaled.consume = (cast, card) => {
            scaled.consume = consume;
            if (!spending.has(item.actor)) spending.set(item.actor, new foundry.utils.Semaphore(1));
            return spending.get(item.actor).add(async () => {
                let previous = card.data?.flags?.dnd5e?.use?.consumed;
                let result = await consume(cast, card);
                if (result === false) await refundRejectedCast(scaled, card, previous);
                return result;
            });
        };
    };
});

Hooks.on("dnd5e.activityConsumption", (activity, config, _message, updates) => {
    let workflow = config.workflow, plan = plans.get(workflow);
    if (!plan?.removed || plan.uuid !== activity.uuid || prepaid(plan.feature)) return;
    let pool = pointPool(plan.feature, workflow);
    if (workflow.aborted || workflow.actor.items.get(plan.feature.id) !== plan.feature || !pool ||
        !canChooseMetamagic(workflow, option, {alreadySelected: true}) ||
        !addMetamagicCost(updates, pool, 1, reservedDistantPoint(workflow))) {
        ui.notifications.warn("This casting can no longer use Subtle Spell. Start the cast again.");
        return false;
    }
});

registerMetamagic({identifier: "metamagicSubtleSpell", name: "Metamagic: Subtle Spell", version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: 25, macro: prepare}]}}, ({activity, config, trigger: {entity}}) => {
    let item = activity.item;
    if (item.type !== "spell" || !pointPool(entity, config.workflow)) return;
    let removed = removable(item);
    if (removed.length) return {detail: "Conceal " + removed.map(k => names[k]).join(", ") + "." + (item.system.properties.has("material") && !removed.includes("material") ? " The material is still required." : "")};
});
