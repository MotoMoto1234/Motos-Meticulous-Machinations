import {ask, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {inuredOption, withInuredApproval} from "../Races/arisen.mjs?mmm=4f20b322f76d35425579";
import {isHealingShot} from "../items/uncommon/shared/healing-arrow.mjs?mmm=4f20b322f76d35425579";
import {applySmiteRider, rollSmiteImpact, healFromSplattering} from "./smite-riders.mjs?mmm=4f20b322f76d35425579";
import {ballisticTypes, castSmiteId, divineSmiteUuid, freeSmiteId,
    hitSpellRules, smiteFeature, smiteModule, smiteOptionPrefix, smiteRules} from "./smite-rules.mjs?mmm=4f20b322f76d35425579";

let cpr = "chris-premades";
let permits = "mmmSmiteCasting";
let plans = new WeakMap();
let damageStarted = new WeakSet();
let finishedAttacks = new WeakSet();
let selections = new WeakMap();
let originalWeaponTerms = new WeakMap();
let recentHits = new Map();
let activeActors = new Set();
let reportedLegacySmites = new Set();
let spellKey = item => item?.flags?.[smiteModule]?.smite;
let medkit = item => item?.flags?.[cpr]?.config ?? {};
let isSmiteOption = key => typeof key === "string" && key.startsWith(smiteOptionPrefix);
let escape = value => foundry.utils.escapeHTML(String(value));

function panel(title, details) {
    return `<section style="padding:14px 16px;margin-bottom:10px;border:1px solid #bc9757;border-radius:10px;background:linear-gradient(135deg,#301d2b,#163242);color:#fff1d8;overflow-wrap:anywhere">
        <h2 style="color:#ffdc93;border:0;margin:0 0 7px">${escape(title)}</h2><p style="margin:0">${escape(details)}</p>
    </section>`;
}

function combatIdentity(workflow) {
    let combat = workflow.token?.document?.combatant?.parent ?? game.combat;
    return combat?.started ? combat : undefined;
}

function turnKey(workflow) {
    let combat = combatIdentity(workflow);
    return combat ? `${combat.uuid}:${combat.round}:${combat.turn}` : "";
}

function onOwnTurn(workflow) {
    let combat = combatIdentity(workflow);
    return !combat || combat.combatant?.actor?.uuid === workflow.actor.uuid;
}

function attackQualifies(workflow, rule) {
    if (!workflow?.attackRoll || workflow.aborted || isHealingShot(workflow)) return false;
    if (MidiQOL.configSettings().autoCheckHit === "none") return false;
    let action = workflow.activity?.getActionType?.(workflow.attackMode) ?? workflow.activity?.actionType;
    if (rule.ranged) return action === "rwak" && workflow.item?.type === "weapon" &&
        CONFIG.DND5E.weaponTypeMap[workflow.item.system.type?.value] === "ranged";
    let unarmed = workflow.item && (workflow.activity?.attack?.type?.classification === "unarmed" ||
        chrisPremades.utils.constants.unarmedAttacks.includes(
        chrisPremades.utils.genericUtils.getIdentifier(workflow.item)) ||
        workflow.item.system.identifier === "unarmed-strike");
    if (unarmed) return action === "mwak" && !rule.weaponOnly && !rule.meleeWeaponOnly && !rule.anyWeapon;
    if (rule.anyWeapon && action === "rwak") return workflow.item?.type === "weapon";
    return workflow.item?.type === "weapon" && workflow.item.system.type?.value !== "natural" &&
        (action === "mwak" || (!rule.meleeWeaponOnly && action === "rwak" && /m$/i.test(workflow.item.system.type?.value ?? "")));
}

function getHits(workflow) {
    return Array.from(new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]))
        .filter(token => token.actor && token.document && !["group", "vehicle"].includes(token.actor.type) &&
            !token.actor.statuses?.has("dead"));
}

function targetAllowed(target, filters) {
    let hp = target.actor.system.attributes?.hp;
    let max = hp?.effectiveMax ?? hp?.max;
    let minimum = Number(filters.minHP ?? 0);
    let maximum = Number(filters.maxHP ?? 100);
    if (max > 0 && ((minimum > 0 && hp.value * 100 / max < minimum) ||
        (maximum < 100 && hp.value * 100 / max > maximum))) return false;
    let threshold = Number(filters.minCR ?? 0);
    let raw = String(target.actor.system.details?.cr ?? "");
    let [numerator, denominator = "1"] = raw.split("/");
    let cr = Math.ceil(Number(numerator) / Number(denominator));
    return !(threshold > 0) || Boolean(raw) && cr >= threshold;
}

function availableDice(actor) {
    if (actor.type === "npc") {
        let hd = actor.system.attributes?.hd;
        return hd?.value > 0 && hd.denomination >= 2
            ? [{item: null, label: actor.name, denomination: `d${hd.denomination}`, available: hd.value}] : [];
    }
    return actor.items.filter(item => item.type === "class" && item.system.hd?.value > 0)
        .map(item => ({item, label: item.name, denomination: item.system.hd.denomination, available: item.system.hd.value}));
}

function availableSlots(actor, level, reserve, spell) {
    let slots = Object.entries(actor.system.spells ?? {}).filter(([key, slot]) =>
        /^(spell[1-9]|pact)$/.test(key) && slot.value > 0);
    if (slots.reduce((sum, [, slot]) => sum + slot.value, 0) <= reserve) return [];
    return slots.filter(([key, slot]) => (slot.level ?? Number(key.slice(5))) >= level).map(([key, slot]) => {
        let slotLevel = slot.level ?? Number(key.slice(5));
        return {kind: "slot", item: spell, key, level: slotLevel,
            label: `Level ${slotLevel}${key === "pact" ? " Pact Magic" : " spell"} slot (${slot.value} left)`};
    }).sort((a, b) => a.level - b.level);
}

function prepared(item) {
    return item.system.method !== "spell" || Number(item.system.prepared) > 0;
}

function sourceOptions(actor, key, feature, filters) {
    let rule = hitSpellRules[key];
    let list = [];
    let reserve = Math.max(0, Number(filters.reserveSlots) || 0);
    let copies = actor.items.filter(item => item.type === "spell" && spellKey(item) === key &&
        !item.getFlag("dnd5e", "cachedFor") && (prepared(item) || key === "divineSmite" && feature));
    for (let spell of copies) {
        let method = spell.system.method;
        let uses = spell.system.uses;
        let innate = ["atwill", "innate"].includes(method);
        if (uses.max > 0 && uses.value > 0) {
            list.push({kind: "use", item: spell, level: spell.system.level, label: `Free spell use (${uses.value} left)`});
        } else if (innate && !uses.max) {
            list.push({kind: "innate", item: spell, level: spell.system.level, label: "Cast without a slot"});
        }
        if (!innate) {
            list.push(...availableSlots(actor, spell.system.level, reserve, spell));
        }
    }
    if (key === "divineSmite" && feature) {
        let activity = feature.system.activities.get(freeSmiteId);
        if (activity?.uses.value > 0) list.unshift({kind: "feature", item: feature, level: rule.level, label: "Paladin's free cast"});
        if (!copies.some(item => !["innate", "atwill"].includes(item.system.method))) {
            list.push(...availableSlots(actor, rule.level, reserve, null));
        }
    }
    return list;
}

function smiteChoices(key, workflow, {manual = false, item} = {}) {
    let rule = hitSpellRules[key];
    if (!rule || !attackQualifies(workflow, rule) || plans.has(workflow)) return;
    let actor = workflow.actor;
    let feature = smiteRules[key] ? actor.items.find(candidate => spellKey(candidate) === smiteFeature) : undefined;
    let spell = item ?? actor.items.find(candidate => spellKey(candidate) === key);
    if (!feature && !spell) return;
    let filters = manual ? {} : medkit(feature ?? spell);
    if (filters.automatic === false || filters.combatOnly && !combatIdentity(workflow) ||
        filters.criticalOnly && !workflow.isCritical) return;
    if (rule.reaction ? MidiQOL.hasUsedReaction(actor) : !onOwnTurn(workflow) || MidiQOL.hasUsedBonusAction(actor)) return;
    let targets = getHits(workflow).filter(target => targetAllowed(target, filters));
    if (!targets.length) return;
    let pools = rule.hitDice ? availableDice(actor) : [];
    if (rule.hitDice && pools.reduce((sum, pool) => sum + pool.available, 0) < rule.hitDice) return;
    let resources = sourceOptions(actor, key, feature, filters);
    if (item) resources = resources.filter(resource => resource.item?.id === item.id);
    if (resources.length) return {key, rule, targets, pools, resources};
}

function legacySmiteOnActor(actor) {
    return actor.items.find(item => {
        let data = item.flags?.[cpr];
        return data && (smiteRules[data.info?.identifier] || data.info?.identifier === smiteFeature) &&
            (data.macros?.midi?.actor?.length || data.embeddedMacros?.some(macro => macro.type === "midi-actor"));
    });
}

function warnLegacySmite(actor, legacy) {
    if (reportedLegacySmites.has(actor.uuid)) return;
    reportedLegacySmites.add(actor.uuid);
    ui.notifications.warn(`Apply the MMM Medkit to ${escape(legacy.name)} and the other smites on ${escape(actor.name)} to use the combined smite menu.`);
}

function eligible(key, workflow) {
    return Boolean(workflow?.actor && !activeActors.has(workflow.actor.uuid) &&
        (!smiteRules[key] || !legacySmiteOnActor(workflow.actor)) && smiteChoices(key, workflow));
}

async function chooseDetails(session, options, canConvert) {
    let {key, rule, targets, resources, pools} = options;
    let fields = [];
    function select(name, label, labels) {
        if (labels.length > 1) fields.push({name, label, options: {currentValue: "0",
            options: labels.map((label, i) => ({value: String(i), label: escape(label)}))}});
    }
    select("target", "Target", targets.map(token => token.name));
    select("resource", "Casting cost", resources.map(resource => resource.label));
    if (key === "ballisticSmite") select("type", "Smite damage type", ballisticTypes.map(type => CONFIG.DND5E.damageTypes[type].label));
    let inputs = fields.length ? [["selectOption", fields]] : [];
    if (canConvert) inputs.push(["checkbox", [{name: "convert", label: "Also convert the weapon damage to the chosen type",
        options: {isChecked: false}}]]);
    if (pools.length > 1) inputs.push(["selectAmount", pools.map((pool, i) => ({
        name: "dice" + i, label: escape(`${pool.label} (${pool.denomination})`),
        options: {minAmount: 0, maxAmount: Math.min(rule.hitDice, pool.available), currentAmount: 0}
    })), {displayAsRows: true, totalMax: rule.hitDice}]);
    let answer = {};
    if (inputs.length) {
        answer = await ask(session, {title: rule.name,
            content: panel(rule.name, rule.hitDice ? `This cast expends ${rule.hitDice} Hit Dice.` : "Choose the details for this hit."),
            inputs, buttons: "okCancel"});
        if (!answer?.buttons || answer.buttons === "cancel") return;
    }
    let target = targets[targets.length === 1 ? 0 : answer.target];
    let resource = resources[resources.length === 1 ? 0 : answer.resource];
    let type = key === "ballisticSmite" ? ballisticTypes[answer.type] : rule.type;
    if (!target || !resource || !type) return;
    let dice = pools.map((pool, i) => ({...pool, count: pools.length === 1 ? rule.hitDice : Number(answer["dice" + i] ?? 0)}));
    if (rule.hitDice && (dice.some(pool => !Number.isInteger(pool.count) || pool.count < 0 || pool.count > pool.available) ||
        dice.reduce((sum, pool) => sum + pool.count, 0) !== rule.hitDice)) {
        ui.notifications.warn(`Choose exactly ${rule.hitDice} available Hit Dice to cast ${rule.name}.`);
        return;
    }
    return {target, resource, type, dice: dice.filter(pool => pool.count), convert: canConvert && answer.convert === true};
}

function damageFormula(key, rule, level, target, dice, type) {
    if (rule.hitDice) return dice.map(pool => `${pool.count}${pool.denomination}[${type}]`).join(" + ");
    let creature = chrisPremades.utils.actorUtils.typeOrRace(target.actor);
    let favored = key === "divineSmite" && ["undead", "fiend"].includes(creature);
    let upcast = rule.upcast ? Math.max(0, level - rule.level) : 0;
    return `${rule.dice + upcast + Number(favored)}d${rule.faces}[${type}]`;
}

async function sourceSpell(actor, resource) {
    if (resource.item) return resource.item;
    let template = await fromUuid(divineSmiteUuid);
    if (!template) return;
    let data = template.toObject();
    data._id = foundry.utils.randomID();
    data.system.prepared = 2;
    return new CONFIG.Item.documentClass(data, {parent: actor});
}

async function castForHit(workflow, resource) {
    let actor = workflow.actor;
    let item = await sourceSpell(actor, resource);
    if (!item) return;
    let isFree = resource.kind === "feature";
    let activity = item.system.activities.get(isFree ? freeSmiteId : castSmiteId);
    if (!activity) return;
    let spellSlot = resource.kind === "slot";
    let usedItem = resource.kind === "use";
    let usage = {
        consume: {spellSlot, resources: usedItem ? [0] : false},
        scaling: isFree ? false : Math.max(0, resource.level - item.system.level),
        midiOptions: {configureDialog: false, ignoreUserTargets: true,
            workflowOptions: {[permits]: true, autoRollDamage: "always", autoFastDamage: true}}
    };
    if (isFree) {
        usage.cause = {activity: activity.relativeUUID, resources: true};
    } else if (spellSlot) usage.spell = {slot: resource.key};
    let result = await MidiQOL.completeActivityUse(activity, usage, {configure: false});
    return result?.aborted ? undefined : result;
}

function currentDice(actor, selected) {
    let available = availableDice(actor);
    return selected.every(pool => available.some(current => current.item?.id === pool.item?.id && current.available >= pool.count));
}

async function consumeDice(actor, selected) {
    let classes = selected.filter(pool => pool.item);
    if (classes.length) await actor.updateEmbeddedDocuments("Item", classes.map(pool => ({
        _id: pool.item.id, "system.hd.spent": Number(pool.item.system.hd.spent ?? 0) + pool.count
    })));
    let npc = selected.find(pool => !pool.item);
    if (npc) await actor.update({"system.attributes.hd.spent": actor.system.attributes.hd.spent + npc.count});
}

function resourceStillAvailable(resource, fresh) {
    return fresh?.resources.some(next => next.kind === resource.kind && next.item?.id === resource.item?.id && next.key === resource.key && next.level === resource.level);
}

async function selectSmite(key, workflow, {manual = false, item, late = false} = {}) {
    let actor = workflow.actor;
    if (activeActors.has(actor.uuid) || plans.has(workflow)) return;
    let legacy = smiteRules[key] && legacySmiteOnActor(actor);
    if (legacy) return warnLegacySmite(actor, legacy);
    let options = smiteChoices(key, workflow, {manual, item});
    if (!options) return;
    activeActors.add(actor.uuid);
    let state = selections.get(workflow);
    let turn = turnKey(workflow);
    let valid = () => !workflow.aborted && !state?.closing && turnKey(workflow) === turn &&
        (!manual || recentHits.get(actor.uuid)?.workflow === workflow && recentHits.get(actor.uuid).expires > Date.now());
    let session = promptSession(actor, valid);
    if (actor.isOwner && !game.user.isGM) session.userId = game.user.id;
    if (game.user.isGM && !actor.hasPlayerOwner) session.userId = game.user.id;
    try {
        let choice = await chooseDetails(session, options, key === "ballisticSmite" && getHits(workflow).length === 1 &&
            !late && !damageStarted.has(workflow));
        if (!choice || !valid()) return;
        let {target, resource, dice, type, convert} = choice;
        let fresh = smiteChoices(key, workflow, {manual, item});
        if (!valid() || !fresh?.targets.includes(target) || !resourceStillAvailable(resource, fresh) || !currentDice(actor, dice)) return;
        let legacyAfterPrompt = smiteRules[key] && legacySmiteOnActor(actor);
        if (legacyAfterPrompt) return warnLegacySmite(actor, legacyAfterPrompt);
        let formula = damageFormula(key, options.rule, resource.level, target, dice, type);
        let cast = await castForHit(workflow, resource);
        if (!cast) return;
        if (dice.length) await consumeDice(actor, dice);
        let alreadyRolled = late || damageStarted.has(workflow) || finishedAttacks.has(workflow);
        let plan = {
            key, spell: cast.item, activity: cast.activity, target, type, formula, convert: convert && !alreadyRolled,
            critical: Boolean(workflow.isCritical), separate: alreadyRolled || getHits(workflow).length > 1
        };
        plans.set(workflow, plan);
        if (late || finishedAttacks.has(workflow)) await resolveSmite(workflow);
    } catch (error) {
        console.error("Machinations smite selection failed", error);
        ui.notifications.error("The smite could not be resolved. Check the console for details.");
    } finally {
        activeActors.delete(actor.uuid);
    }
}

async function choose({args, workflow}) {
    let argument = args?.[0];
    let key = argument?.macroPass?.slice(smiteOptionPrefix.length).split(".")[0];
    if (!hitSpellRules[key]) return argument?.roll;
    await selectSmite(key, workflow);
    return argument.roll;
}

function wrapOptionalDialog(wrapped, button, ...args) {
    let workflow = this.data?.targetObject;
    if (workflow && selections.has(workflow)) return;
    if (workflow && this.data.rollMode === "damageRoll" && this.data.flags.some(isSmiteOption) && !originalWeaponTerms.has(workflow)) {
        originalWeaponTerms.set(workflow, this.data.currentRoll.terms.length);
    }
    if (workflow && button?.key === inuredOption) {
        return holdForSelection(this, workflow, valid =>
            withInuredApproval(this.data.currentRoll, valid, () => wrapped(button, ...args)));
    }
    if (!workflow || !(isSmiteOption(button?.key) || this.data.rollMode === "damageRoll" && plans.has(workflow))) {
        return wrapped(button, ...args);
    }
    return holdForSelection(this, workflow, () => wrapped(button, ...args));
}

async function holdForSelection(app, context, submit) {
    let state = {closing: false, closed: null};
    selections.set(context, state);
    let close = app.data.close;
    let ownRender = Object.getOwnPropertyDescriptor(app, "render");
    let render = app.render.bind(app);
    let timeout = app.timeRemaining;
    clearTimeout(app.timeoutId);
    clearTimeout(app.secondTimeoutId);
    app.timeoutId = undefined;
    app.secondTimeoutId = undefined;
    app.data.close = (...args) => {
        state.closing = true;
        state.closed = args;
    };
    // Midi refreshes its options after a callback even if the user closed the window while it was pending.
    app.render = (...args) => state.closing ? Promise.resolve(app) : render(...args);
    try {
        await submit(() => !state.closing);
    } finally {
        selections.delete(context);
        app.data.close = close;
        if (ownRender) Object.defineProperty(app, "render", ownRender);
        else delete app.render;
        if (state.closed) await close(...state.closed);
        else {
            if (plans.has(context)) app.data.flags = app.data.flags.filter(flag => !isSmiteOption(flag));
            if (!app.data.flags.length) await app.close();
            else {
                app.timeRemaining = Math.max(1, timeout);
                app.timeoutId = setTimeout(() => app.close(), app.timeRemaining * 1000);
                app.set1SecondTimeout();
                await app.render({force: true});
            }
        }
    }
}

function convertWeaponDamage(workflow, plan) {
    if (!plan.convert || !workflow.damageRolls?.[0]) return;
    let [roll, ...otherRolls] = workflow.damageRolls;
    let type = roll.options.type;
    let copy = Roll.fromData(roll.toJSON());
    let count = originalWeaponTerms.get(workflow) ?? copy.terms.length;
    let weaponTerms = copy.terms.slice(0, count);
    let addedTerms = copy.terms.slice(count);
    if (!weaponTerms.length || addedTerms.length && addedTerms[0].operator !== "+") return;
    for (let term of weaponTerms) if (term.options?.flavor === type) term.options.flavor = plan.type;
    let weapon = roll.constructor.fromTerms(weaponTerms, {...roll.options, type: plan.type});
    if (addedTerms.length > 1) otherRolls.unshift(roll.constructor.fromTerms(addedTerms.slice(1), {...roll.options}));
    return workflow.setDamageRolls([weapon, ...otherRolls]);
}

async function addSmiteDamage(workflow) {
    let plan = plans.get(workflow);
    if (workflow.attackRoll) damageStarted.add(workflow);
    if (!plan || plan.damageReady || workflow.aborted || !getHits(workflow).includes(plan.target)) return;
    plan.damageReady = true;
    if (plan.key === "splatteringSmite") return;
    await convertWeaponDamage(workflow, plan);
    plan.roll = await rollSmiteImpact(workflow, plan);
    if (!plan.separate) await workflow.setBonusDamageRolls([...(workflow.bonusDamageRolls ?? []), plan.roll]);
}

async function resolveSmite(workflow) {
    let plan = plans.get(workflow);
    if (!plan || plan.done || workflow.aborted || !getHits(workflow).includes(plan.target)) return;
    plan.done = true;
    if (plan.separate && plan.key !== "splatteringSmite") {
        plan.roll ??= await rollSmiteImpact(workflow, plan);
        await MidiQOL.applyTokenDamage([{type: plan.type, value: plan.roll.total, properties: new Set(["mgc", "spell"])}],
            plan.roll.total, new Set([plan.target]), plan.spell, new Set(), {workflow});
    }
    await applySmiteRider(workflow, plan, onOwnTurn(workflow), turnKey(workflow));
}

function rememberHit(workflow) {
    let actor = workflow.actor;
    if (!workflow.attackRoll || !actor?.items.some(item => spellKey(item))) return;
    if (workflow.aborted || !getHits(workflow).length) {
        recentHits.delete(actor.uuid);
        return;
    }
    let legacy = legacySmiteOnActor(actor);
    if (legacy) warnLegacySmite(actor, legacy);
    let now = Date.now();
    for (let [key, hit] of recentHits) if (hit.expires <= now) recentHits.delete(key);
    recentHits.set(actor.uuid, {workflow, turn: turnKey(workflow), expires: now + 120000});
}

async function finishAttack(workflow) {
    if (finishedAttacks.has(workflow)) return;
    if (workflow.attackRoll) finishedAttacks.add(workflow);
    let hit = recentHits.get(workflow.actor?.uuid);
    if (hit?.workflow === workflow) hit.complete = true;
    if (workflow.attackRoll && !workflow.aborted && getHits(workflow).length &&
        attackQualifies(workflow, smiteRules.divineSmite) && onOwnTurn(workflow)) {
        await healFromSplattering(workflow, turnKey(workflow));
    }
    await resolveSmite(workflow);
}

function castGuard({activity, config}) {
    let mark = spellKey(activity.item);
    let feature = mark === smiteFeature && activity.id === freeSmiteId;
    let key = feature ? "divineSmite" : mark;
    if ((!feature && activity.id !== castSmiteId) || !hitSpellRules[key] || config.midiOptions?.workflowOptions?.[permits]) return;
    let actor = activity.actor;
    let hit = recentHits.get(actor.uuid);
    let manual = {manual: true, item: activity.item, late: hit?.complete};
    if (!hit || hit.expires <= Date.now() || hit.turn !== turnKey(hit.workflow) ||
        !smiteChoices(key, hit.workflow, manual)) {
        ui.notifications.warn(`Make a qualifying hit with ${actor.name} before casting ${activity.item.name}.`);
        return false;
    }
    setTimeout(() => selectSmite(key, hit.workflow, manual), 0);
    return false;
}

Hooks.once("ready", () => {
    CONFIG.MachinationsSmites = {eligible, choose};
    Hooks.on("midi-qol.preTargeting", castGuard);
    Hooks.on("midi-qol.AttackRollComplete", rememberHit);
    Hooks.on("midi-qol.DamageRollComplete", async workflow => {
        try {await addSmiteDamage(workflow);} catch (error) {console.error("Machinations smite damage failed", error);}
    });
    Hooks.on("midi-qol.RollComplete", async workflow => {
        try {await finishAttack(workflow);} catch (error) {console.error("Machinations smite rider failed", error);}
    });
    if (globalThis.libWrapper && MidiQOL.apps?.RollModifyDialog) {
        libWrapper.register(smiteModule, "MidiQOL.apps.RollModifyDialog.prototype.submit", wrapOptionalDialog, "WRAPPER");
    }
});
