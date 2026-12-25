import {castingItem, pointsLine, preferences, stampCast} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {prepaid, registerMetamagic} from "./metamagic-chooser.mjs?mmm=4f20b322f76d35425579";

let identifier = "metamagicEmpoweredSpell";
let workflowBudgets = new WeakMap();
let parentItems = new WeakMap();
let pendingUses = new Map();
let queues = new WeakMap();
let seenRolls = new WeakMap();
let deferredFeatures = new WeakMap();
let deferredObservers = new WeakMap();
let deferredAdjustments = new WeakMap();

export function afterDeferredDamage(workflow, adjust) {
    deferredAdjustments.set(workflow, adjust);
}

// Midi clones a use per target. CPR starts each indexed bolt from its parent cast's spell copy.
async function useSpell(wrapped, usage = {}, ...args) {
    if (castingItem(this.item)) usage = stampCast(usage);
    if (this.item?.type !== "spell" || !this.actor) return wrapped(usage, ...args);
    let options = usage.midiOptions ?? {};
    let index = options["chris-premades"]?.multiWorkflowAttack;
    let budget = Number.isInteger(index) ? parentItems.get(this.item) : undefined;
    if (!budget) {
        if (Number.isInteger(index) || this.type !== "attack" ||
            (!this.item.system?.linkedActivity?.item?.flags?.["motos-meticulous-machinations"]?.inscriptionCreator &&
                !chrisPremades.utils.itemUtils.getItemByIdentifier(this.actor, identifier) &&
                !chrisPremades.utils.itemUtils.getItemByIdentifier(this.actor, "dragonTouchedFocusStirring") &&
                !chrisPremades.utils.itemUtils.getItemByIdentifier(this.actor, "strigFeatherRobe"))) return wrapped(usage, ...args);
        budget = {};
    }
    let key = foundry.utils.randomID();
    pendingUses.set(key, budget);
    try {
        usage.midiOptions = {...options, workflowOptions: {...options.workflowOptions, mmmEmpoweredUse: key}};
        return await wrapped(usage, ...args);
    } finally {
        pendingUses.delete(key);
    }
}

Hooks.once("ready", () => {
    for (let type of ["attack", "damage"]) libWrapper.register("motos-meticulous-machinations",
        `CONFIG.DND5E.activityTypes.${type}.documentClass.prototype.use`, useSpell, "WRAPPER");
    libWrapper.register("motos-meticulous-machinations", "MidiQOL.Workflow.prototype.rollDeferredOtherDamage",
        async function (wrapped, ...args) {
            let feature = deferredFeatures.get(this);
            let observer = deferredObservers.get(this);
            let adjust = deferredAdjustments.get(this);
            if (!this.otherDamageConfig || !(feature || observer || adjust)) return wrapped(...args);
            let before = this.otherDamageRolls;
            let value = await wrapped(...args);
            let after = this.otherDamageRolls;
            if (after?.length && after !== before) {
                if (observer) await observer(this);
                if (feature) await damage({workflow: this, trigger: {entity: feature}});
                if (adjust) await adjust(this);
                if (after !== this.otherDamageRolls) await this.displayDamageRolls();
            }
            return value;
        }, "WRAPPER");
});

function bindCast({config, trigger: {entity: feature}}) {
    let workflow = config.workflow;
    if (workflow.item?.type !== "spell") return;
    deferredFeatures.set(workflow, feature);
    spellDamageGroup(workflow);
}

export function spellDamageGroup(workflow, observer) {
    if (observer) deferredObservers.set(workflow, observer);
    let options = workflow.workflowOptions;
    let parent = options.triggeringWorkflowId && MidiQOL.Workflow.getWorkflow(options.triggeringWorkflowId);
    let budget = parent && parent.actor === workflow.actor && parent.item?.uuid === workflow.item?.uuid
        ? budgetFor(parent) : pendingUses.get(options.mmmEmpoweredUse);
    if (budget) workflowBudgets.set(workflow, budget);
    return budgetFor(workflow);
}

function budgetFor(workflow) {
    if (!workflowBudgets.has(workflow)) {
        if (Number.isInteger(workflow.workflowOptions["chris-premades"]?.multiWorkflowAttack)) return;
        workflowBudgets.set(workflow, {});
    }
    return workflowBudgets.get(workflow);
}

export function linkBolts({workflow}) {
    if (workflow.item.type !== "spell" || workflow.item === workflow.actor.items.get(workflow.item.id)) return;
    let budget = budgetFor(workflow);
    if (budget) parentItems.set(workflow.item, budget);
}

function costActivity(feature) {
    let cost = feature.system.activities.get("utilityMeESclass");
    let target = cost?.consumption.targets[0];
    if (target?.type === "itemUses" && feature.actor.items.get(target.target)?.system.uses?.value >= 1) return cost;
}

function collectDice(roll, type, entries) {
    if (["healing", "temphp", "midi-none"].includes(type)) return;
    for (let term of roll.terms) {
        if (term.roll?.terms) collectDice(term.roll, term.flavor || type, entries);
        else if (term.rolls) term.rolls.forEach((child, i) => {
            if (!term.results || term.results[i]?.active) collectDice(child, term.flavor || type, entries);
        });
        else if (Number.isInteger(term.faces)) {
            let damageType = term.flavor || type;
            if (["healing", "temphp", "midi-none"].includes(damageType)) continue;
            for (let result of term.results) {
                if (result.active && !result.discarded) entries.push({term, result, type: damageType});
            }
        }
    }
}

async function refreshTotal(roll, changed) {
    let dirty = false;
    for (let term of roll.terms) {
        if (changed.has(term)) dirty = true;
        else if (term.roll?.terms && await refreshTotal(term.roll, changed)) dirty = true;
        else if (term.rolls) {
            let any = false;
            for (let [i, child] of term.rolls.entries()) {
                if (!await refreshTotal(child, changed)) continue;
                any = true;
                if (term.results) term.results[i].result = child.total;
            }
            if (any && term.function) term.result = await term.function(...term.rolls.map(child => child.product));
            if (any) dirty = true;
        }
    }
    if (dirty) roll._total = roll._evaluateTotal();
    return dirty;
}

async function pickDice(choices, max, spell, paid, feature) {
    let escape = foundry.utils.escapeHTML;
    let tiles = choices.map(({term, result, type}, i) => {
        let label = escape(CONFIG.DND5E.damageTypes[type]?.label || type || "Damage");
        let value = escape(String(result.count ?? result.result));
        let faces = term.faces;
        return `<label class="mmm-empower-die" data-type="${escape(type || "")}" data-faces="${faces}">
            <input type="checkbox" name="empowerDie" value="${i}" aria-label="Die ${i + 1}, ${value} on d${faces}, ${label}">
            <span class="die-tile" aria-hidden="true">
                <i class="fa-solid fa-check"></i><span class="die-face">${value}</span>
                <span class="die-kind">d${faces} · ${label}</span>
            </span>
        </label>`;
    });
    let content = document.createElement("div");
    content.innerHTML = `<section class="mmm-empower-panel">
        ${pointsLine(feature.actor, feature)}<header><strong>${escape(spell)}</strong><output aria-live="polite">0 of ${max} rerolls selected</output></header>
        <p>${paid ? "Your point is already spent. " : ""}Choose the dice to reroll. You keep the new results.</p>
        <div class="die-grid" role="group" aria-label="Damage dice">${tiles.join("")}</div>
    </section>`;
    let indices = await foundry.applications.api.DialogV2.wait({
        window: {title: feature.name, icon: "fa-solid fa-dice"}, classes: ["mmm-empower-dialog"],
        position: {width: 460}, modal: false, rejectClose: false, content,
        buttons: [
            {action: "skip", label: "Skip", callback: () => []},
            {action: "reroll", label: paid ? "Reroll selected" : "Reroll · 1 Sorcery Point", disabled: true,
                callback: (_event, button) => Array.from(button.form.querySelectorAll("input[name=empowerDie]:checked"), input => Number(input.value))}
        ],
        render: (_event, dialog) => {
            let inputs = [...dialog.element.querySelectorAll("input[name=empowerDie]")];
            let counter = dialog.element.querySelector("output");
            let confirm = dialog.element.querySelector("button[data-action=reroll]");
            let update = () => {
                let count = inputs.filter(input => input.checked).length;
                counter.textContent = `${count} of ${max} rerolls selected`;
                confirm.disabled = !count || count > max;
                for (let input of inputs) input.disabled = !input.checked && count >= max;
            };
            for (let input of inputs) input.addEventListener("change", update);
            update();
        }
    });
    return (indices ?? []).map(i => choices[i]);
}

async function offer(workflow, feature, budget) {
    if (prepaid(feature)) budget.remaining ??= Math.max(1, workflow.actor.system.abilities.cha.mod);
    if (budget.remaining === undefined && preferences(workflow.actor).empowered === false) return;
    let max = budget.remaining ?? Math.max(1, workflow.actor.system.abilities.cha.mod);
    if (!max || workflow.aborted || (budget.remaining === undefined && !costActivity(feature))) return;
    let seen = seenRolls.get(workflow) ?? new WeakSet();
    seenRolls.set(workflow, seen);
    let rolls = [];
    let choices = [];
    for (let field of ["damageRolls", "otherDamageRolls"]) {
        for (let [i, original] of (workflow[field] ?? []).entries()) {
            if (seen.has(original)) continue;
            seen.add(original);
            let snapshot = JSON.stringify(original);
            let copy = Roll.fromJSON(snapshot);
            copy.data = original.data;
            let entries = [];
            collectDice(copy, original.options.type || workflow.defaultDamageType, entries);
            if (!entries.length) continue;
            rolls.push({field, i, original, copy, snapshot});
            choices.push(...entries);
        }
    }
    if (!choices.length) return;
    let phase = workflow.currentAction;
    let selected = await pickDice(choices, max, workflow.item.name, budget.remaining !== undefined, feature);
    let valid = () => !workflow.aborted && workflow.currentAction === phase && (prepaid(feature) || workflow.actor.items.get(feature.id) === feature) &&
        rolls.every(({field, i, original, snapshot}) => workflow[field]?.[i] === original && JSON.stringify(original) === snapshot);
    if (!selected.length || selected.length > max || !valid()) return;
    if (budget.remaining === undefined && (!costActivity(feature) || selected.length > Math.max(1, workflow.actor.system.abilities.cha.mod))) return;

    let changed = new Set();
    for (let {term, result} of selected) {
        let modifiers = term.modifiers.filter(m => !/^(?:[kd][hl]?\d*)$/i.test(m)).join("");
        let replacement = await chrisPremades.utils.rollUtils.rollDice(`1d${term.faces}${modifiers}`, {entity: feature});
        result.active = false;
        result.rerolled = true;
        term.results.push(...replacement.dice[0].results);
        changed.add(term);
    }
    let revisions = new Map();
    for (let {field, i, copy} of rolls) {
        if (!await refreshTotal(copy, changed)) continue;
        if (!revisions.has(field)) revisions.set(field, [...workflow[field]]);
        revisions.get(field)[i] = copy;
        seen.add(copy);
    }
    if (!valid()) return;
    if (budget.remaining === undefined) {
        let activity = costActivity(feature);
        if (!activity) return;
        let message = {};
        if (!await activity.consume({consume: {resources: true}}, message) && !message.data?.flags?.dnd5e?.use?.consumed) return;
    }
    budget.remaining = (budget.remaining ?? Math.max(1, workflow.actor.system.abilities.cha.mod)) - selected.length;
    for (let [field, updated] of revisions) {
        if (field === "damageRolls") await workflow.setDamageRolls(updated);
        else await workflow.setOtherDamageRolls(updated);
    }
}

async function damage({workflow, trigger: {entity: feature}}) {
    if (workflow.item.type !== "spell" || workflow.aborted || workflow.activity.type === "heal" ||
        (workflow.activity.attack && !workflow.hitTargets.size && !workflow.hitTargetsEC?.size)) return;
    deferredFeatures.set(workflow, feature);
    let budget = budgetFor(workflow);
    if (!budget) return;
    if (!queues.has(feature.actor)) queues.set(feature.actor, new foundry.utils.Semaphore(1));
    await queues.get(feature.actor).add(offer, workflow, feature, budget);
}

registerMetamagic({
    identifier, name: "Metamagic: Empowered Spell", version: "1.0",
    midi: {actor: [
        {pass: "preTargeting", priority: 5, macro: bindCast},
        {pass: "rollFinished", priority: 1, macro: linkBolts},
        {pass: "damageRollComplete", priority: 80, macro: damage}
    ]}
});
