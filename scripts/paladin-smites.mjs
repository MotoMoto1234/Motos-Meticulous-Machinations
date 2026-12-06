import {ask, buttons, promptSession} from "./prompts.mjs";
import {inuredOption, withInuredApproval} from "./arisen.mjs";
import {isHealingShot} from "./items/uncommon/shared/healing-arrow.mjs";
import {applySmiteRider, rollSmiteImpact, healFromSplattering} from "./smite-riders.mjs";
import {ballisticTypes, castSmiteId, divineSmiteUuid, freeSmiteId,
    smiteFeature, smiteModule, smiteOptionPrefix, smiteRules} from "./smite-rules.mjs";

const cpr = "chris-premades";
const permits = "mmmSmiteCasting";
const plans = new WeakMap();
const damageStarted = new WeakSet();
const finishedAttacks = new WeakSet();
const selections = new WeakMap();
const automatic = new WeakMap();
const recentHits = new Map();
const activeActors = new Set();
const reportedLegacySmites = new Set();
const spellKey = item => item?.flags?.[smiteModule]?.smite;
const medkit = item => item?.flags?.[cpr]?.config ?? {};
const isSmiteOption = key => typeof key === "string" && key.startsWith(smiteOptionPrefix);
const escape = value => foundry.utils.escapeHTML(String(value));

function panel(title, details) {
    return `<section style="padding:14px 16px;margin-bottom:10px;border:1px solid #bc9757;border-radius:10px;background:linear-gradient(135deg,#301d2b,#163242);color:#fff1d8;overflow-wrap:anywhere">
        <h2 style="color:#ffdc93;border:0;margin:0 0 7px">${escape(title)}</h2><p style="margin:0">${escape(details)}</p>
    </section>`;
}

function combatIdentity(workflow) {
    const combat = workflow.token?.document?.combatant?.parent ?? game.combat;
    return combat?.started ? combat : undefined;
}

function turnKey(workflow) {
    const combat = combatIdentity(workflow);
    return combat ? `${combat.uuid}:${combat.round}:${combat.turn}` : "";
}

function onOwnTurn(workflow) {
    const combat = combatIdentity(workflow);
    return !combat || combat.combatant?.actor?.uuid === workflow.actor.uuid;
}

function attackQualifies(workflow, rule) {
    if (!workflow?.attackRoll || workflow.aborted || isHealingShot(workflow)) return false;
    if (MidiQOL.configSettings().autoCheckHit === "none") return false;
    const action = workflow.activity?.actionType;
    if (rule.ranged) return action === "rwak" && workflow.item?.type === "weapon" &&
        CONFIG.DND5E.weaponTypeMap[workflow.item.system.type?.value] === "ranged";
    const unarmed = workflow.item && (chrisPremades.utils.constants.unarmedAttacks.includes(
        chrisPremades.utils.genericUtils.getIdentifier(workflow.item)) ||
        workflow.item.system.identifier === "unarmed-strike");
    if (unarmed) return action === "mwak" && !rule.meleeWeaponOnly && !rule.anyWeapon;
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
    const hp = target.actor.system.attributes?.hp;
    const max = hp?.effectiveMax ?? hp?.max;
    const minimum = Number(filters.minHP ?? 0);
    const maximum = Number(filters.maxHP ?? 100);
    if (max > 0 && ((minimum > 0 && hp.value * 100 / max < minimum) ||
        (maximum < 100 && hp.value * 100 / max > maximum))) return false;
    const threshold = Number(filters.minCR ?? 0);
    const raw = String(target.actor.system.details?.cr ?? "");
    const [numerator, denominator = "1"] = raw.split("/");
    const cr = Math.ceil(Number(numerator) / Number(denominator));
    return !(threshold > 0) || Boolean(raw) && cr >= threshold;
}

function availableDice(actor) {
    const pools = actor.items.filter(item => item.type === "class" &&
        /^d(?:6|8|10|12)$/.test(item.system.hd?.denomination)).map(item => ({
        item, label: item.name, denomination: item.system.hd.denomination,
        available: Math.max(0, Number(item.system.hd.max ?? item.system.levels) - Number(item.system.hd.spent ?? 0))
    })).filter(pool => pool.available > 0);
    if (pools.length || actor.type === "character") return pools;
    const hd = actor.system.attributes?.hd;
    return hd?.max > hd?.spent && /^d(?:6|8|10|12)$/.test(hd.denomination)
        ? [{item: null, label: actor.name, denomination: hd.denomination, available: hd.max - hd.spent}] : [];
}

function availableSlots(actor, level, reserve, spell) {
    const slots = Object.entries(actor.system.spells ?? {}).filter(([key, slot]) =>
        /^(spell[1-9]|pact)$/.test(key) && slot.value > 0);
    if (slots.reduce((sum, [, slot]) => sum + slot.value, 0) <= reserve) return [];
    return slots.filter(([key, slot]) => (slot.level ?? Number(key.slice(5))) >= level).map(([key, slot]) => {
        const slotLevel = slot.level ?? Number(key.slice(5));
        return {kind: "slot", item: spell, key, level: slotLevel,
            label: `Level ${slotLevel}${key === "pact" ? " Pact Magic" : " spell"} slot (${slot.value} left)`};
    }).sort((a, b) => a.level - b.level);
}

function prepared(item) {
    return item.system.method !== "spell" || Number(item.system.prepared) > 0;
}

function sourceOptions(actor, key, feature, filters) {
    const rule = smiteRules[key];
    const list = [];
    const reserve = Math.max(0, Number(filters.reserveSlots) || 0);
    const copies = actor.items.filter(item => item.type === "spell" && spellKey(item) === key &&
        !item.getFlag("dnd5e", "cachedFor") && (prepared(item) || key === "divineSmite" && feature));
    for (const spell of copies) {
        const method = spell.system.method;
        const uses = spell.system.uses;
        const innate = ["atwill", "innate"].includes(method);
        if (uses.max > 0 && uses.value > 0) {
            list.push({kind: "use", item: spell, level: spell.system.level, label: `Free spell use (${uses.value} left)`});
        } else if (innate && !uses.max) {
            list.push({kind: "innate", item: spell, level: spell.system.level, label: "Cast without a slot"});
        }
        if (!innate) list.push(...availableSlots(actor, spell.system.level, reserve, spell));
    }
    if (key === "divineSmite" && feature) {
        const activity = feature.system.activities.get(freeSmiteId);
        if (activity?.uses.value > 0) list.unshift({kind: "feature", item: feature, level: rule.level, label: "Paladin's free cast"});
        if (!copies.some(item => !["innate", "atwill"].includes(item.system.method))) {
            list.push(...availableSlots(actor, rule.level, reserve, null));
        }
    }
    return list;
}

function smiteChoices(key, workflow, {manual = false, item} = {}) {
    const rule = smiteRules[key];
    if (!rule || !attackQualifies(workflow, rule) || plans.has(workflow)) return;
    const actor = workflow.actor;
    const feature = actor.items.find(candidate => spellKey(candidate) === smiteFeature);
    const spell = item ?? actor.items.find(candidate => spellKey(candidate) === key);
    if (!feature && !spell) return;
    const filters = manual ? {} : medkit(feature ?? spell);
    if (filters.automatic === false || filters.combatOnly && !combatIdentity(workflow) ||
        filters.criticalOnly && !workflow.isCritical) return;
    if (rule.reaction ? MidiQOL.hasUsedReaction(actor) : !onOwnTurn(workflow) || MidiQOL.hasUsedBonusAction(actor)) return;
    const targets = getHits(workflow).filter(target => targetAllowed(target, filters));
    if (!targets.length) return;
    const pools = rule.hitDice ? availableDice(actor) : [];
    if (rule.hitDice && pools.reduce((sum, pool) => sum + pool.available, 0) < rule.hitDice) return;
    let resources = sourceOptions(actor, key, feature, filters);
    if (item) resources = resources.filter(resource => resource.item?.id === item.id);
    if (resources.length) return {key, rule, targets, pools, resources};
}

function legacySmiteOnActor(actor) {
    return actor.items.find(item => {
        const data = item.flags?.[cpr];
        return data && (smiteRules[data.info?.identifier] || data.info?.identifier === smiteFeature) &&
            (data.macros?.midi?.actor?.length || data.embeddedMacros?.some(macro => macro.type === "midi-actor"));
    });
}

function warnLegacySmite(actor, legacy) {
    if (reportedLegacySmites.has(actor.uuid)) return;
    reportedLegacySmites.add(actor.uuid);
    ui.notifications.warn(`Apply the MMM Medkit to ${escape(legacy.name)} and the other smites on ${escape(actor.name)} to use the combined smite menu.`);
}

function eligible(key, workflow, damageRolls) {
    try {
        if (!workflow?.actor || workflow.aborted || plans.has(workflow) || activeActors.has(workflow.actor.uuid)) return false;
        let state = automatic.get(workflow);
        if (!state) {
            const legacy = legacySmiteOnActor(workflow.actor);
            state = {legacy, offers: new Map(), weaponTerms: damageRolls?.[0]?.terms?.length};
            automatic.set(workflow, state);
            if (legacy) warnLegacySmite(workflow.actor, legacy);
        }
        if (state.legacy) return false;
        if (!state.offers.has(key)) state.offers.set(key, Boolean(smiteChoices(key, workflow)));
        return state.offers.get(key);
    } catch (error) {
        console.warn("Machinations could not evaluate a smite option", error);
        return false;
    }
}

async function pickRow(session, rule, entries, question, label) {
    if (entries.length === 1) return entries[0];
    const chosen = await buttons(session, rule.name, panel(rule.name, question),
        entries.map((entry, index) => [escape(label(entry)), String(index)]));
    return chosen === undefined || chosen === null || chosen === "" ? undefined : entries[Number(chosen)];
}

async function pickDice(session, options) {
    const {rule, pools} = options;
    if (!rule.hitDice) return [];
    if (pools.length === 1) return [{...pools[0], count: rule.hitDice}];
    const answer = await ask(session, {title: rule.name,
        content: panel(rule.name, `Choose exactly ${rule.hitDice} Hit Dice to expend.`),
        inputs: [["number", pools.map((pool, index) => ({
            label: escape(`${pool.label} (${pool.denomination}, ${pool.available} available)`),
            name: String(index), options: {currentValue: 0}
        })), {displayAsRows: true}]], buttons: "okCancel"});
    if (!answer?.buttons || answer.buttons === "cancel") return;
    const selection = pools.map((pool, index) => ({...pool, count: Number(answer[index] ?? 0)}));
    if (selection.some(pool => !Number.isInteger(pool.count) || pool.count < 0 || pool.count > pool.available) ||
        selection.reduce((sum, pool) => sum + pool.count, 0) !== rule.hitDice) {
        ui.notifications.warn(`Choose exactly ${rule.hitDice} available Hit Dice to cast ${rule.name}.`);
        return;
    }
    return selection.filter(pool => pool.count);
}

function damageFormula(key, rule, level, target, dice, type) {
    if (rule.hitDice) return dice.map(pool => `${pool.count}${pool.denomination}[${type}]`).join(" + ");
    const creature = chrisPremades.utils.actorUtils.typeOrRace(target.actor);
    const favored = key === "divineSmite" && ["undead", "fiend"].includes(creature);
    const upcast = rule.upcast ? Math.max(0, level - rule.level) : 0;
    return `${rule.dice + upcast + Number(favored)}d${rule.faces}[${type}]`;
}

async function sourceSpell(actor, resource) {
    if (resource.item) return resource.item;
    const template = await fromUuid(divineSmiteUuid);
    if (!template) return;
    const data = template.toObject();
    data._id = foundry.utils.randomID();
    data.system.prepared = 2;
    return new CONFIG.Item.documentClass(data, {parent: actor});
}

async function castForHit(workflow, resource) {
    const actor = workflow.actor;
    const item = await sourceSpell(actor, resource);
    if (!item) return;
    const isFree = resource.kind === "feature";
    const activity = item.system.activities.get(isFree ? freeSmiteId : castSmiteId);
    if (!activity) return;
    const spellSlot = resource.kind === "slot";
    const usedItem = resource.kind === "use";
    const usage = {
        consume: {spellSlot, resources: usedItem ? [0] : false},
        scaling: isFree ? false : Math.max(0, resource.level - item.system.level),
        midiOptions: {configureDialog: false, ignoreUserTargets: true,
            workflowOptions: {[permits]: true, autoRollDamage: "always", autoFastDamage: true}}
    };
    if (isFree) {
        usage.cause = {activity: activity.relativeUUID, resources: true};
    } else if (spellSlot) usage.spell = {slot: resource.key};
    const result = await MidiQOL.completeActivityUse(activity, usage, {configure: false});
    return result?.aborted ? undefined : result;
}

function currentDice(actor, selected) {
    const available = availableDice(actor);
    return selected.every(pool => available.some(current => current.item?.id === pool.item?.id && current.available >= pool.count));
}

async function consumeDice(actor, selected) {
    const classes = selected.filter(pool => pool.item);
    if (classes.length) await actor.updateEmbeddedDocuments("Item", classes.map(pool => ({
        _id: pool.item.id, "system.hd.spent": Number(pool.item.system.hd.spent ?? 0) + pool.count
    })));
    const npc = selected.find(pool => !pool.item);
    if (npc) await actor.update({"system.attributes.hd.spent": actor.system.attributes.hd.spent + npc.count});
}

function resourceStillAvailable(resource, fresh) {
    return fresh?.resources.some(next => next.kind === resource.kind && next.item?.id === resource.item?.id && next.key === resource.key);
}

async function selectSmite(key, workflow, {manual = false, item, late = false} = {}) {
    const actor = workflow.actor;
    if (activeActors.has(actor.uuid) || plans.has(workflow)) return;
    const legacy = legacySmiteOnActor(actor);
    if (legacy) return warnLegacySmite(actor, legacy);
    const options = smiteChoices(key, workflow, {manual, item});
    if (!options) return;
    activeActors.add(actor.uuid);
    const state = selections.get(workflow);
    const turn = turnKey(workflow);
    const valid = () => !workflow.aborted && !state?.closing && turnKey(workflow) === turn;
    const session = promptSession(actor, valid);
    if (actor.isOwner && !game.user.isGM) session.userId = game.user.id;
    if (game.user.isGM && !actor.hasPlayerOwner) session.userId = game.user.id;
    try {
        const target = await pickRow(session, options.rule, options.targets, "Choose which creature takes the smite.", target => target.name);
        if (!target || !valid()) return;
        const resource = await pickRow(session, options.rule, options.resources, "Choose how to pay for this smite.", resource => resource.label);
        if (!resource || !valid()) return;
        const dice = await pickDice(session, options);
        if (!dice || !valid()) return;
        let type = options.rule.type;
        let convert = false;
        if (key === "ballisticSmite") {
            const kinds = ballisticTypes.map(type => ({type, name: CONFIG.DND5E.damageTypes[type].label}));
            const choice = await pickRow(session, options.rule, kinds, "Choose the smite's damage type.", entry => entry.name);
            if (!choice || !valid()) return;
            type = choice.type;
            if (options.targets.length === 1 && !late) {
                const selection = await buttons(session, options.rule.name,
                    panel(options.rule.name, `The smite deals ${choice.name} damage. You may also change the weapon's damage to that type.`),
                    [["Keep weapon damage", "keep"], ["Convert weapon damage", "convert"]]);
                if (!selection || !valid()) return;
                convert = selection === "convert";
            }
        }
        const fresh = smiteChoices(key, workflow, {manual, item});
        if (!valid() || !fresh?.targets.includes(target) || !resourceStillAvailable(resource, fresh) || !currentDice(actor, dice)) return;
        const legacyAfterPrompt = legacySmiteOnActor(actor);
        if (legacyAfterPrompt) return warnLegacySmite(actor, legacyAfterPrompt);
        const formula = damageFormula(key, options.rule, resource.level, target, dice, type);
        const cast = await castForHit(workflow, resource);
        if (!cast) return;
        if (dice.length) await consumeDice(actor, dice);
        const alreadyRolled = late || damageStarted.has(workflow);
        const plan = {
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
    const argument = args?.[0];
    const key = argument?.macroPass?.slice(smiteOptionPrefix.length).split(".")[0];
    if (!smiteRules[key]) return argument?.roll;
    await selectSmite(key, workflow);
    return argument.roll;
}

function wrapOptionalDialog(wrapped, button, ...args) {
    const workflow = this.data?.targetObject;
    if (workflow && selections.has(workflow)) return;
    if (workflow && button?.key === inuredOption) {
        return holdForSelection(this, workflow, valid =>
            withInuredApproval(this.data.currentRoll, valid, () => wrapped(button, ...args)));
    }
    if (!workflow || !isSmiteOption(button?.key)) return wrapped(button, ...args);
    return holdForSelection(this, workflow, () => wrapped(button, ...args));
}

async function holdForSelection(app, context, submit) {
    const state = {closing: false, closed: null};
    selections.set(context, state);
    const close = app.data.close;
    const ownRender = Object.getOwnPropertyDescriptor(app, "render");
    const render = app.render.bind(app);
    const timeout = app.timeRemaining;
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
    const [roll, ...otherRolls] = workflow.damageRolls;
    const type = roll.options.type;
    const copy = Roll.fromData(roll.toJSON());
    const count = automatic.get(workflow)?.weaponTerms ?? copy.terms.length;
    const weaponTerms = copy.terms.slice(0, count);
    const addedTerms = copy.terms.slice(count);
    if (!weaponTerms.length || addedTerms.length && addedTerms[0].operator !== "+") return;
    for (const term of weaponTerms) if (term.options?.flavor === type) term.options.flavor = plan.type;
    const weapon = roll.constructor.fromTerms(weaponTerms, {...roll.options, type: plan.type});
    if (addedTerms.length > 1) otherRolls.unshift(roll.constructor.fromTerms(addedTerms.slice(1), {...roll.options}));
    return workflow.setDamageRolls([weapon, ...otherRolls]);
}

async function addSmiteDamage(workflow) {
    const plan = plans.get(workflow);
    if (workflow.attackRoll) damageStarted.add(workflow);
    if (!plan || plan.damageReady || workflow.aborted || !getHits(workflow).includes(plan.target)) return;
    plan.damageReady = true;
    if (plan.key === "splatteringSmite") return;
    await convertWeaponDamage(workflow, plan);
    plan.roll = await rollSmiteImpact(workflow, plan);
    if (!plan.separate) await workflow.setBonusDamageRolls([...(workflow.bonusDamageRolls ?? []), plan.roll]);
}

async function resolveSmite(workflow) {
    const plan = plans.get(workflow);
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
    const actor = workflow.actor;
    if (!workflow.attackRoll || workflow.aborted || !getHits(workflow).length ||
        !actor?.items.some(item => spellKey(item))) return;
    const now = Date.now();
    for (const [key, hit] of recentHits) if (hit.expires <= now) recentHits.delete(key);
    recentHits.set(actor.uuid, {workflow, turn: turnKey(workflow), expires: now + 120000});
}

async function finishAttack(workflow) {
    if (workflow.attackRoll) finishedAttacks.add(workflow);
    const hit = recentHits.get(workflow.actor?.uuid);
    if (hit?.workflow === workflow) hit.complete = true;
    if (workflow.attackRoll && !workflow.aborted && getHits(workflow).length &&
        attackQualifies(workflow, smiteRules.splatteringSmite) && onOwnTurn(workflow)) {
        await healFromSplattering(workflow, turnKey(workflow));
    }
    await resolveSmite(workflow);
}

function castGuard({activity, config}) {
    const mark = spellKey(activity.item);
    const feature = mark === smiteFeature && activity.id === freeSmiteId;
    const key = feature ? "divineSmite" : mark;
    if ((!feature && activity.id !== castSmiteId) || !smiteRules[key] || config.midiOptions?.workflowOptions?.[permits]) return;
    const actor = activity.actor;
    const hit = recentHits.get(actor.uuid);
    const manual = {manual: true, item: feature ? undefined : activity.item, late: hit?.complete};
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
