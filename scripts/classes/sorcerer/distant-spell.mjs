import {pointsLine} from "./metamagic-preferences.mjs?mmm=c2c558221e75cd487e16";
import {prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=c2c558221e75cd487e16";
import "./metamagic-cast-card.mjs?mmm=c2c558221e75cd487e16";
import {canChooseMetamagic} from "./metamagic-options.mjs?mmm=c2c558221e75cd487e16";

let offered = new WeakSet();
let extended = new WeakSet();
let payments = new WeakMap();
let spending;
let moduleId = "motos-meticulous-machinations";

function costActivity(feature) {
    if (prepaid(feature)) return feature;
    let cost = feature?.system.activities.get("utilityMeDSclass");
    let target = cost?.consumption.targets[0];
    if (target?.type === "itemUses" && feature.actor.items.get(target.target)?.system.uses?.value >= 1) return cost;
}

export function extendedRange(range) {
    let {convertLength, defaultUnits} = dnd5e.utils;
    if (range.units !== "touch") {
        if (!Object.hasOwn(CONFIG.DND5E.movementUnits, range.units) || !Number.isFinite(range.value)) return;
        let feet = convertLength(range.value, range.units, "ft");
        if (feet > 5) return {value: range.value * 2, units: range.units};
        if (feet !== 5) return;
    }
    let units = defaultUnits("length");
    return {value: convertLength(30, "ft", units), units};
}

function applyRange(activity, range) {
    let {formatLength} = dnd5e.utils;
    let labels = {range: formatLength(range.value, range.units), rangeParts: formatLength(range.value, range.units, {parts: true})};
    Object.assign(activity.range, range, {scalar: true, override: true});
    Object.assign(activity.labels, labels);
    Object.assign(activity.item.system.range, range, {scalar: true});
    Object.assign(activity.item.labels, labels);
    extended.add(activity.range);
}

async function askRange(activity, feature, range) {
    let from = activity.range.units === "touch" ? "Touch" : dnd5e.utils.formatLength(activity.range.value, activity.range.units);
    let to = dnd5e.utils.formatLength(range.value, range.units);
    let escape = foundry.utils.escapeHTML;
    let content = document.createElement("div");
    content.innerHTML = `<section class="distant-panel">${pointsLine(feature.actor, feature)}<strong>${escape(activity.item.name)}</strong>
        <div class="range-chart">
            <div class="range-stop"><span>Normal range</span><b>${escape(from)}</b></div>
            <span class="range-bearing" aria-hidden="true"><i class="fa-solid fa-location-arrow"></i></span>
            <div class="range-stop extended"><span>Extended range</span><b>${escape(to)}</b></div>
        </div></section>`;
    return foundry.applications.api.DialogV2.wait({
        window: {title: feature.name, icon: "fa-solid fa-compass"}, classes: ["mmm-distant-dialog"],
        position: {width: 440}, modal: false, rejectClose: false, content,
        buttons: [{action: "normal", label: "Cast normally", default: true},
            {action: "extend", label: "Extend · 1 Sorcery Point"}]
    });
}

async function offer({activity, config, trigger: {entity: feature}}) {
    let workflow = config.workflow;
    if (activity.item.type !== "spell" || activity.type === "cast" || workflow.aborted || offered.has(workflow) ||
        !canChooseMetamagic(workflow, "mmmDistantSpell") ||
        workflow.workflowOptions.isTriggered || workflow.workflowOptions.isOverTime ||
        workflow.workflowOptions["chris-premades"]?.multiWorkflowAttack !== undefined ||
        activity.isOverTimeFlag || activity.midiProperties?.automationOnly ||
        chrisPremades.utils.workflowUtils.isSustainedRoll(workflow) || !costActivity(feature)) return;
    let range = extendedRange(activity.range);
    if (!range) return;
    offered.add(workflow);

    let chosen = selected(workflow, "Distant");
    let choice = chosen === undefined ? await askRange(activity, feature, range) : chosen && "extend";
    if (choice !== "extend" || workflow.aborted || !canChooseMetamagic(workflow, "mmmDistantSpell")) return;
    if (!costActivity(feature) || workflow.actor.items.get(feature.id) !== feature) {
        ui.notifications.warn("Distant Spell is no longer available. Cast again to choose your range.");
        return true;
    }
    config.mmmDistantSpellActivity = activity.uuid;
    workflow.workflowOptions = {...workflow.workflowOptions, mmmDistantSpell: feature.id, ...(prepaid(feature) ? {mmmDistantSpellPaid: true} : {})};
    applyRange(activity, range);
}

function prepareCastCopy(activity, config) {
    if (config.mmmDistantSpellActivity !== activity.uuid || extended.has(activity.range)) return;
    let range = extendedRange(activity.range);
    if (!range) {
        ui.notifications.warn("This spell’s configured range no longer qualifies for Distant Spell.");
        return false;
    }
    applyRange(activity, range);
}

Hooks.on("dnd5e.preUseActivity", prepareCastCopy);
Hooks.on("dnd5e.preActivityConsumption", (activity, config, message) => {
    if (config.mmmDistantSpellActivity !== activity.uuid) return;
    if (prepareCastCopy(activity, config) === false) return false;
    let {units, value} = activity.range;
    foundry.utils.setProperty(message, "data.flags." + moduleId + ".distantSpellRange", {id: activity.id, units, value});
});

async function pay(workflow) {
    if (workflow.aborted) return false;
    let feature = workflow.actor.items.get(workflow.workflowOptions.mmmDistantSpell);
    let cost = costActivity(feature);
    if (cost) {
        let message = {};
        let paid;
        try {
            paid = await cost.consume({consume: {resources: true}}, message);
        } catch (error) {
            console.error("Distant Spell could not complete Sorcery Point consumption.", error);
        }
        if (paid || message.data?.flags?.dnd5e?.use?.consumed) {
            workflow.workflowOptions = {...workflow.workflowOptions, mmmDistantSpellPaid: true};
            return;
        }
    }
    ui.notifications.warn("Distant Spell could not spend its Sorcery Point. The cast was canceled.");
    workflow.aborted = true;
    await workflow.refundConsumption();
    return false;
}

Hooks.on("midi-qol.premades.postPreambleComplete", workflow => {
    if (!workflow.workflowOptions.mmmDistantSpell || workflow.workflowOptions.mmmDistantSpellPaid) return;
    if (!payments.has(workflow)) {
        spending ??= new foundry.utils.Semaphore(1);
        payments.set(workflow, spending.add(pay, workflow));
    }
    return payments.get(workflow);
});

registerMetamagic({
    identifier: "metamagicDistantSpell",
    name: "Metamagic: Distant Spell",
    version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: 10, macro: offer}]}
}, ({activity, config, trigger: {entity}}) => {
    let range = extendedRange(activity.range);
    if (range && costActivity(entity) && canChooseMetamagic(config.workflow, "mmmDistantSpell")) return {detail: "Extend range to " + dnd5e.utils.formatLength(range.value, range.units) + "."};
});
