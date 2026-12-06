import {buttons, promptSession} from "./prompts.mjs";

const moduleId = "motos-meticulous-machinations";
const cpr = "chris-premades";
const pendingDamage = new WeakMap();
const freezeQueues = new Map();
const slickQueues = new Map();
const utils = () => globalThis.chrisPremades.utils;
const key = effect => effect.flags[moduleId]?.waterMonsterEffect;
const ownsEffect = (effect, kind, origin) => key(effect) === kind && (!origin || effect.origin === origin);
const findEffect = (actor, kind, origin) => actor.effects.find(effect => ownsEffect(effect, kind, origin));
const uuid = token => token?.document?.uuid;
const contains = (set, token) => Array.from(set ?? []).some(entry => (uuid(entry) ?? entry?.uuid ?? entry) === uuid(token));
const activityFor = (item, identifier) => item?.system.activities.get(item.flags[cpr]?.activityIdentifiers?.[identifier]);

function rollActivity(activity, target, workflowOptions) {
    return MidiQOL.completeActivityUse(activity, {consume: false, midiOptions: {
        configureDialog: false, ignoreUserTargets: true, targetUuids: [uuid(target)], workflowOptions
    }}, {configure: false});
}

function turnDuration(combatant) {
    const combat = combatant?.combat;
    return combat?.started ? {startRound: combat.round, startTurn: combat.turn, combat: combat.id}
        : {seconds: CONFIG.time.roundTime || 6, startTime: game.time.worldTime};
}

function effectData(item, kind, name, {duration = {}, specialDuration = [], changes = [], statuses = [], flags = {}} = {}) {
    return {name, img: item.img, description: "", origin: item.uuid, transfer: false, duration, changes, statuses,
        flags: {dae: {stackable: "multi", specialDuration}, [moduleId]: {waterMonsterEffect: kind, ...flags}}};
}

async function upsertEffect(actor, kind, item, data) {
    const previous = findEffect(actor, kind, item.uuid);
    if (!previous) return utils().effectUtils.createEffect(actor, data, {animate: false});
    await utils().genericUtils.update(previous, {...data, disabled: false});
    return previous;
}

function serialize(queues, id, task) {
    const earlier = queues.get(id) ?? Promise.resolve();
    const next = earlier.catch(() => {}).then(task);
    queues.set(id, next);
    return next.finally(() => { if (queues.get(id) === next) queues.delete(id); });
}

function freezeFeature(actor) {
    return actor.items.find(item => item.flags[cpr]?.info?.identifier === "waterElementalFreeze");
}

function tagColdDamage(actor, damage, options) {
    if (!options || !freezeFeature(actor)) return;
    const cold = damage.reduce((sum, part) => sum + (part.type === "cold" ? part.value : 0), 0);
    options.mmmFreezeCold = cold;
}

function trackDamageApplication(actor, _amount, updates, options) {
    if (!(options?.mmmFreezeCold >= 1) || !freezeFeature(actor)) return;
    const hp = actor.system.attributes.hp;
    const loss = hp.value - (updates["system.attributes.hp.value"] ?? hp.value)
        + (hp.temp ?? 0) - (updates["system.attributes.hp.temp"] ?? hp.temp ?? 0);
    pendingDamage.set(options, {actorUuid: actor.uuid, hasLoss: loss > 0});
}

async function applyFreeze(actor, _amount, options) {
    const pending = options && pendingDamage.get(options);
    if (pending?.actorUuid !== actor.uuid) return;
    pendingDamage.delete(options);
    if (!pending.hasLoss) return;
    const combatant = (options.midi?.targetUuid && fromUuidSync(options.midi.targetUuid)?.combatant)
        ?? game.combat?.combatants.find(entry => entry.actor?.uuid === actor.uuid);
    const duration = turnDuration(combatant);
    await serialize(freezeQueues, actor.uuid, async () => {
        const item = freezeFeature(actor);
        if (!item) return;
        await upsertEffect(actor, "freeze", item, effectData(item, "freeze", "Freeze (Speed −20 ft.)", {
            duration, specialDuration: ["turnEnd", "combatEnd"],
            changes: [{key: "system.attributes.movement.all", mode: 0, value: "-20", priority: 20}]
        }));
    });
}

async function choose(actor, title, content, choices, valid) {
    return buttons(promptSession(actor, valid), title, content, choices);
}

async function resolveAttack(workflow, kind) {
    if (workflow.aborted || !workflow.attackRoll || workflow.activity.type !== "attack" || workflow.mmmWaterAttackResolved) return;
    workflow.mmmWaterAttackResolved = true;
    for (const target of workflow.targets) {
        if (!target.actor) continue;
        let hit = contains(workflow.hitTargets, target) || contains(workflow.hitTargetsEC, target);
        if (MidiQOL.configSettings().autoCheckHit === "none") {
            const name = foundry.utils.escapeHTML(target.name);
            const answer = await choose(workflow.actor, workflow.item.name, `<p>Did the attack hit ${name}?</p>`,
                [["Hit", "hit"], ["Miss", "miss"]], () => !workflow.aborted);
            if (!answer) continue;
            hit = answer === "hit";
        }
        if (kind === "iceShard" && !hit) {
            const damage = activityFor(workflow.item, "ethereal");
            if (damage) await rollActivity(damage, target, {autoRollDamage: "always", autoFastDamage: true, noProvokeReaction: true});
        }
        if (kind !== "squirt" || !hit) continue;
        const duration = turnDuration(workflow.token?.document?.combatant);
        await upsertEffect(target.actor, "sap", workflow.item, effectData(workflow.item, "sap", "Squirt: Sap", {
            duration, specialDuration: ["1Attack", "turnStartSource", "combatEnd"],
            changes: [{key: "flags.midi-qol.disadvantage.attack.all", mode: 0, value: "1", priority: 20}]
        }));
        const eligible = () => !workflow.aborted && target.document.parent?.tokens.has(target.id)
            && !utils().actorUtils.checkTrait(target.actor, "ci", "blinded");
        if (!workflow.isCritical || !eligible()) continue;
        const name = foundry.utils.escapeHTML(target.name);
        const blind = await choose(workflow.actor, "Squirt", `<p>Blind ${name} until the end of its next turn?</p>`,
            [["Blind Target", "blind"], ["Skip", "skip"]], eligible);
        if (blind !== "blind") continue;
        await upsertEffect(target.actor, "squirtBlind", workflow.item, effectData(workflow.item, "squirtBlind", "Squirt: Blinded", {
            duration: turnDuration(target.document.combatant), specialDuration: ["turnEnd", "combatEnd"], statuses: ["blinded"]
        }));
    }
}

async function rollStealth(actor) {
    const [roll] = await actor.rollSkill({skill: "ste"}) ?? [];
    return Number.isFinite(roll?.total) ? roll.total : undefined;
}

async function hide(workflow, form, requiredEffect) {
    if (workflow.aborted || workflow.mmmHideResolved) return;
    workflow.mmmHideResolved = true;
    const {actor, item} = workflow;
    const previous = findEffect(actor, "hidden", item.uuid);
    if (form === "reveal") {
        if (previous) await utils().genericUtils.remove(previous);
        return;
    }
    const dc = await rollStealth(actor);
    if (requiredEffect && (!requiredEffect.active || !actor.effects.has(requiredEffect.id))) return;
    if (dc === undefined && !requiredEffect) return;
    if (!(dc >= 15)) {
        if (previous) await utils().genericUtils.remove(previous);
        return;
    }
    const label = form === "puddle" ? "Puddle" : "Ice Patch";
    await upsertEffect(actor, "hidden", item, effectData(item, "hidden", `Hidden (${label}, DC ${dc} to Find)`, {
        statuses: ["invisible"], specialDuration: ["1Attack"], flags: {form, stealthDC: dc}
    }));
}

async function revealOnVocalSpell(workflow) {
    if (workflow.aborted || workflow.item.type !== "spell" || !workflow.item.system.properties.has("vocal")) return;
    const hidden = findEffect(workflow.actor, "hidden");
    if (hidden) await utils().genericUtils.remove(hidden);
}

async function waterInvisibility(workflow, immersed) {
    if (workflow.aborted || workflow.mmmImmersionResolved) return;
    workflow.mmmImmersionResolved = true;
    const {actor, item} = workflow;
    if (immersed) {
        await upsertEffect(actor, "immersed", item, effectData(item, "immersed", "Invisible in Water", {statuses: ["invisible"]}));
    } else {
        const effect = findEffect(actor, "immersed", item.uuid);
        if (effect) await utils().genericUtils.remove(effect);
    }
}

async function slickSave(item, token, dc) {
    const settings = MidiQOL.configSettings();
    if (settings.autoCheckSaves === "none") {
        const userId = utils().socketUtils.firstOwner(token.actor, true);
        if (!userId) return;
        const blind = settings.rollSavesBlind?.some(entry => entry === "all" || entry === "dex");
        const [roll] = await MidiQOL.socket().executeAsUser("rollAbility", userId, {
            saveDetails: {actorUuid: token.actor.uuid, rollType: "save", rollAbilities: ["dex"], rollDC: dc, saveItemUuid: item.uuid},
            displayOptions: {chatMessage: true, rollMode: blind ? "blindroll" : "gmroll"}
        }) ?? [];
        if (typeof roll?.isSuccess === "boolean") return !roll.isSuccess;
        if (Number.isFinite(roll?.total)) return roll.total < dc;
        return;
    }
    const save = utils().activityUtils.duplicateActivity(activityFor(item, "slickSave"));
    save.updateSource({"save.dc.calculation": "", "save.dc.formula": String(dc)});
    save.prepareData();
    save.prepareFinalData();
    const result = await rollActivity(save, token);
    if (!result || result.aborted || !result.saveResults?.some(roll => Number.isFinite(roll?.total))) return;
    if (contains(result.saves, token)) return false;
    if (contains(result.failedSaves, token)) return true;
}

function slickEnemy(source, target) {
    if (!target?.actor || target.actor.uuid === source.actor?.uuid || target.actor.statuses.has("dead")) return false;
    return source.disposition * target.document.disposition < 0;
}

function slickMovementKey(template) {
    const combat = game.combat;
    return combat?.started && (!combat.scene || combat.scene.id === template.parent.id) ? `${combat.id}/${combat.round}/${combat.turn}`
        : String(game.time.worldTime);
}

async function slickTargets(template, candidates, turn) {
    await serialize(slickQueues, template.uuid, async () => {
        const state = template.flags[moduleId]?.slickFloor;
        if (!state || !template.parent.templates.has(template.id)) return;
        const item = await fromUuid(state.itemUuid);
        const source = template.parent.tokens.get(state.sourceTokenId);
        if (!source || !activityFor(item, "slickSave")) return;
        const entered = state.entered?.turn === turn ? [...state.entered.tokens] : [];
        for (const token of candidates) {
            if (!template.parent.templates.has(template.id)) break;
            if (!slickEnemy(source, token) || token.document.elevation !== template.elevation || entered.includes(token.id)) continue;
            const failure = await slickSave(item, token, state.dc);
            if (failure === undefined) continue;
            if (turn !== null && template.parent.templates.has(template.id)) {
                entered.push(token.id);
                await utils().genericUtils.update(template, {[`flags.${moduleId}.slickFloor.entered`]: {turn, tokens: entered}});
            }
            if (!failure || token.actor.statuses.has("prone") || utils().actorUtils.checkTrait(token.actor, "ci", "prone")) continue;
            await utils().effectUtils.applyConditions(token.actor, ["prone"]);
        }
    });
}

async function slickEntry({entity: template, token}, landing = false) {
    if (landing) {
        const origin = token.document.movement?.origin?.elevation;
        if (origin === undefined || origin === template.elevation) return;
    }
    await slickTargets(template, [token], slickMovementKey(template));
}

async function slickCast(workflow, entryMacros) {
    const {actor, item, token, template} = workflow;
    if (workflow.aborted || workflow.activity.id !== activityFor(item, "slickCast")?.id || !token || !template?.object
        || workflow.mmmSlickResolved) return;
    workflow.mmmSlickResolved = true;
    const dc = activityFor(item, "slickSave")?.save.dc.value;
    if (!Number.isFinite(dc)) return;
    const lifetime = await utils().effectUtils.createEffect(actor, effectData(item, "slickFloor", "Slick Floor", {
        duration: turnDuration(token.document.combatant), specialDuration: ["turnStart", "combatEnd"], flags: {templateUuid: template.uuid}
    }), {animate: false});
    if (!lifetime) return;
    try {
        await utils().genericUtils.update(template, {"flags.dnd5e.dependentOn": lifetime.uuid,
            [`flags.${cpr}.template.name`]: `Slick Floor ${template.id}`, [`flags.${cpr}.embeddedMacros`]: entryMacros,
            [`flags.${moduleId}.slickFloor`]: {itemUuid: item.uuid, sourceTokenId: token.id, dc}});
    } catch (error) {
        await utils().genericUtils.remove(lifetime);
        throw error;
    }
    await slickTargets(template, utils().templateUtils.getTokensInTemplate(template), null);
    const hidden = findEffect(actor, "hidden");
    if (hidden?.active && hidden.flags[moduleId].form === "puddle") {
        const valid = () => hidden.active && actor.effects.has(hidden.id) && !workflow.aborted;
        const response = await choose(actor, "Slick Floor", "<p>Make a Stealth check to stay hidden in puddle form?</p>",
            [["Roll Stealth", "roll"], ["Reveal", "reveal"]], valid);
        if (valid()) {
            if (response === "roll") {
                const hideItem = await fromUuid(hidden.origin);
                if (hideItem) await hide({actor, item: hideItem}, "puddle", hidden);
            } else await utils().genericUtils.remove(hidden);
        }
    } else if (hidden?.active) await utils().genericUtils.remove(hidden);
}

async function rechargeSlick(trigger) {
    const {entity: item, currentRound, previousRound, currentTurn, previousTurn} = trigger;
    if (currentRound < previousRound || (currentRound === previousRound && currentTurn <= previousTurn)) return;
    if (item.system.uses.spent > 0) await item.system.uses.rollRecharge({apply: true}, {configure: false});
}

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api, waterMonsters: {resolveAttack, hide, revealOnVocalSpell, waterInvisibility, slickEntry, slickCast, rechargeSlick}};
    Hooks.on("dnd5e.calculateDamage", tagColdDamage);
    Hooks.on("midi-qol.preTargetDamageApplication", (token, {damageItem}) => {
        if (token?.actor && damageItem?.damageDetail) tagColdDamage(token.actor, damageItem.damageDetail, damageItem.calcDamageOptions);
    });
    Hooks.on("dnd5e.preApplyDamage", trackDamageApplication);
    Hooks.on("dnd5e.applyDamage", (...args) => {
        void applyFreeze(...args).catch(error => console.error("Machinations Freeze failed", error));
    });
    Hooks.on("deleteActiveEffect", (effect, _options, userId) => {
        if (userId !== game.user.id || key(effect) !== "slickFloor") return;
        const template = fromUuidSync(effect.flags[moduleId].templateUuid);
        if (template) void utils().genericUtils.remove(template).catch(error => console.error("Machinations Slick Floor cleanup failed", error));
    });
});
