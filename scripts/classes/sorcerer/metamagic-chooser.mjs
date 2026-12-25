import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {balance, held, nextCast, preferences, remind} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {remainingMetamagic} from "./metamagic-options.mjs?mmm=4f20b322f76d35425579";

let casts = new WeakMap();
let handlers = new Map();
let inscriptions = new WeakMap();
let prepaidScrolls = new WeakSet();

export function prepaid(feature) {
    return prepaidScrolls.has(feature);
}

export async function inscribedPass(workflow, pass, context = {}) {
    let entry = inscriptions.get(workflow);
    if (!entry || workflow.aborted || entry.done.has(pass)) return;
    entry.done.add(pass);
    for (let handler of handlers.get(entry.key)) {
        if (handler.pass !== pass) continue;
        if (await handler.macro({...context, workflow, trigger: {entity: entry.scroll}})) return false;
    }
}

export function bindInscription(workflow, scroll, key, change) {
    if (!handlers.has(key)) throw new Error("Unknown Metamagic option");
    prepaidScrolls.add(scroll);
    inscriptions.set(workflow, {scroll, key, done: new Set()});
    casts.set(workflow, {skip: true, selected: new Map([[key, {key, change, targets: []}]])});
}

let configurations = new WeakMap();

export async function configureCasting({activity, config, dialog}) {
    if (configurations.has(config.workflow)) return configurations.get(config.workflow);
    let usage = activity._prepareUsageConfig(config);
    if (config.midiOptions?.spellLevel) usage.spell = {...usage.spell, slot: "spell" + config.midiOptions.spellLevel};
    if (dialog.configure !== false && activity._requiresConfigurationDialog(usage)) {
        let Dialog = dialog.applicationClass ?? activity.metadata.usage.dialog;
        try {
            await Dialog.create(activity, usage, dialog.options);
        } catch (error) {
            if (error) console.warn("Metamagic could not configure this casting.", error);
            return null;
        }
        for (let [key, value] of Object.entries(usage)) {
            if (!["workflow", "midiOptions", "event"].includes(key)) config[key] = value;
        }
        if (config.midiOptions?.spellLevel) delete config.midiOptions.spellLevel;
        dialog.configure = false;
    }
    configurations.set(config.workflow, usage);
    return usage;
}

export function selected(workflow, key) {
    let cast = casts.get(workflow);
    return cast ? cast.selected.get(key) ?? false : undefined;
}

function followup(activity, config) {
    let options = config.workflow.workflowOptions, checks = config.midiOptions?.proceedChecks;
    return options.isTriggered || options.triggeringWorkflowId || options.isOverTime || activity.isOverTimeFlag ||
        options["chris-premades"]?.multiWorkflowAttack !== undefined || activity.midiProperties?.automationOnly ||
        (activity.type === "attack" && options.targetConfirmation === "never" && checks?.checkReaction === false && checks.checkBonusAction === false) ||
        chrisPremades.utils.workflowUtils.isSustainedRoll(config.workflow);
}

async function collect(context, key, describe) {
    let {activity, config, trigger: {entity: feature}} = context, workflow = config.workflow;
    if (activity.item.id === feature.id && activity.item.type === "feat" && await remind(activity)) return true;
    if (!describe || activity.type === "cast" ||
        (activity.item.type !== "spell" && !activity.item.flags?.dnd5e?.spellLevel)) return;
    let cast = casts.get(workflow);
    if (!cast) {
        let actor = workflow.actor;
        let skip = (config.mmmBypassMetamagic ?? held()) || workflow.aborted || workflow.workflowOptions.mmmCounterspellAttempt ||
            remainingMetamagic(workflow) <= 0 || followup(activity, config) ||
            (preferences(actor).prompt === false && !nextCast.has(actor.uuid));
        cast = {skip, candidates: new Map(), selected: new Map()};
        casts.set(workflow, cast);
    }
    if (cast.skip || cast.shown || cast.candidates.has(key)) return;
    if (activity.item.type !== "spell" && key !== "Quickened") return;
    if (workflow.workflowOptions[key === "Careful" ? "mmmCarefulSpellTargets" : "mmm" + key + "Spell"]) return;
    let cost = ["Quickened", "Heightened"].includes(key) ? 2 : 1;
    let points = balance(workflow.actor, feature);
    if (!(points >= cost)) return;
    let details = await describe(context);
    if (details?.cancel) return true;
    if (details) cast.candidates.set(key, {key, cost, feature, ...details});
}

function targetFields(option, workflow) {
    let tokens = [...(game.user.targets ?? [])].filter(t => t.actor?.system.isCreature && (option.key !== "Careful" || t.actor !== workflow.actor));
    if (!tokens.length || workflow.activity.target?.template?.type) return "";
    let hidden = chrisPremades.utils.genericUtils.getCPRSetting("hideNames");
    return tokens.map((token, i) => {
        let name = hidden && token.document.disposition <= 0 ? "Unknown target " + (i + 1) : token.document.name;
        return `<label><input type="${option.key === "Careful" ? "checkbox" : "radio"}" name="${option.key}Target" value="${foundry.utils.escapeHTML(token.document.uuid)}"> ${foundry.utils.escapeHTML(name)}</label>`;
    }).join("");
}

async function show({config}) {
    let workflow = config.workflow, cast = casts.get(workflow);
    if (!cast || cast.skip || cast.shown || !cast.candidates.size || workflow.aborted) return;
    cast.shown = true;
    let options = [...cast.candidates.values()].filter(o => balance(workflow.actor, o.feature) >= o.cost)
        .sort((a, b) => a.key.localeCompare(b.key));
    if (!options.length || (preferences(workflow.actor).prompt === false && !nextCast.has(workflow.actor.uuid))) return;
    nextCast.delete(workflow.actor.uuid);
    let limit = remainingMetamagic(workflow);
    let points = balance(workflow.actor, options[0].feature);
    let escape = foundry.utils.escapeHTML;
    let rows = options.map(o => {
        let detail = o.detail ? `<small>${escape(o.detail)}</small>` : "";
        let extra = o.elements ? `<select aria-label="Change damage type" name="change">${o.elements.map(([value, label]) =>
            `<option value="${escape(value)}">${escape(label)}</option>`).join("")}</select>` : "";
        if (o.targets) extra += targetFields(o, workflow);
        if (o.override) extra += '<label><input type="checkbox" name="override"> Quicken anyway this turn</label>';
        return `<div class="mmm-meta-option"><label><input type="checkbox" name="meta" value="${o.key}"><span>${o.key} Spell</span><b>${o.cost} SP</b></label>
            ${detail}<div data-detail="${o.key}" hidden>${extra}</div></div>`;
    }).join("");
    let selection = await foundry.applications.api.DialogV2.wait({
        window: {title: "Metamagic · " + workflow.item.name, icon: "fa-solid fa-wand-sparkles"}, classes: ["mmm-metamagic-dialog"],
        modal: false, rejectClose: false, position: {width: 480},
        content: `<section><header>Choose up to ${limit} · <b>${points} Sorcery Point${points === 1 ? "" : "s"} available</b></header>${rows}<output aria-live="polite">0 SP selected</output></section>`,
        buttons: [{action: "normal", label: "Cast normally", default: true}, {action: "use", label: "Use Metamagic", disabled: true,
            callback: (_e, button) => [...button.form.querySelectorAll("input[name=meta]:checked")].map(input => ({
                key: input.value, change: button.form.elements.change?.value, override: button.form.elements.override?.checked,
                targets: [...button.form.querySelectorAll(`input[name="${input.value}Target"]:checked`)].map(t => t.value)
            }))}],
        render: (_e, app) => {
            let form = app.element;
            let update = () => {
                let inputs = [...form.querySelectorAll("input[name=meta]")], checked = inputs.filter(i => i.checked);
                let cost = checked.reduce((sum, i) => sum + cast.candidates.get(i.value).cost, 0);
                for (let i of inputs) {
                    i.disabled = !i.checked && (checked.length >= limit || cost + cast.candidates.get(i.value).cost > points);
                    form.querySelector(`[data-detail="${i.value}"]`).hidden = !i.checked;
                }
                let wardCount = form.querySelectorAll("input[name=CarefulTarget]:checked").length;
                let tooMany = checked.some(i => i.value === "Careful") && wardCount > Math.max(1, workflow.actor.system.abilities.cha.mod);
                let needsOverride = checked.some(i => cast.candidates.get(i.value).override) && !form.querySelector("input[name=override]:checked");
                form.querySelector("output").textContent = tooMany ? "Choose fewer protected creatures." : `${cost} SP selected · ${points - cost} remaining`;
                form.querySelector('[data-action="use"]').disabled = !checked.length || tooMany || needsOverride || cost > points || checked.length > limit;
            };
            form.addEventListener("change", update);
            update();
        }
    });
    if (selection == null) return true;
    if (!Array.isArray(selection) || !selection.length) return;
    let chosen = selection.map(s => cast.candidates.get(s.key));
    if (workflow.aborted || selection.length > remainingMetamagic(workflow) || chosen.some(o => !o || workflow.actor.items.get(o.feature.id) !== o.feature) ||
        chosen.reduce((sum, o) => sum + o.cost, 0) > balance(workflow.actor, chosen[0].feature)) {
        ui.notifications.warn("Metamagic availability changed. Start the cast again.");
        return true;
    }
    cast.selected = new Map(selection.map(s => [s.key, s]));
}

export function registerMetamagic(definition, describe) {
    let key = definition.identifier.slice("metamagic".length, -"Spell".length);
    handlers.set(key, definition.midi.actor.slice());
    definition.midi.actor = definition.midi.actor.map(handler => ({...handler, macro: context => {
        if (!inscriptions.has(context.config?.workflow ?? context.workflow)) return handler.macro(context);
    }}));
    definition.midi.actor.push({pass: "preTargeting", priority: -101, macro: context => collect(context, key, describe)});
    if (describe) definition.midi.actor.push({pass: "preTargeting", priority: -100, unique: "mmmMetamagicChooser", macro: show});
    registerItemMacros(definition);
}
