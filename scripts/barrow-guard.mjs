import {buttons, promptSession} from "./prompts.mjs";
import {registerDarkRider, riderPower} from "./dark-rider.mjs";
import {registerRequest, requestUser} from "./user-requests.mjs";
import {confirmGMAction, ownsActor} from "./spend-permissions.mjs";

export const moduleId = "motos-meticulous-machinations";
const cpr = "chris-premades";
const deathKnight = "barrowGuardDeathKnight";
const siphoning = "barrowGuardSiphoningSouls";
const necropolis = "barrowGuardMightOfTheNecropolis";
export const graveLord = "barrowGuardGraveLord";
export const castellan = "barrowGuardTombCastellan";
export const activityIds = {
    summon: "utilityDKDRclNe2", restore: "BarrowRestore001", mount: "BarrowMount00001",
    dismiss: "BarrowDismiss001", soul: "saveDeatKSRclNe1",
    soulSave: "saveBarrGDDclNe0", escape: "BarrowEscape0001"
};
const locks = new Map();
const guarded = new WeakSet();
const deathOffers = new Map();
const retaliation = new WeakMap();

export const utils = () => globalThis.chrisPremades.utils;
export const feature = (actor, id = deathKnight) => actor?.items?.find(item => item.flags[cpr]?.info?.identifier === id);
export const pool = actor => feature(actor)?.system.uses;
export const dc = actor => 8 + actor.system.abilities.con.mod + actor.system.attributes.prof;
export const escape = value => foundry.utils.escapeHTML(String(value));
export const inRange = (a, b, range, wallsBlock = false) => {
    if (!a || !b || a.document.parent !== b.document.parent) return false;
    const distance = MidiQOL.getDistance(a, b, {wallsBlock, includeCover: false});
    return distance >= 0 && distance <= range;
};
const canReact = actor => !MidiQOL.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false, false);
const activeGM = () => game.users.activeGM;
const authoritative = () => activeGM()?.id === game.user.id;
const notify = reason => ui.notifications.warn(reason);

export function draugrDie(actor) {
    const scale = actor.getRollData().scale?.["barrow-guard"]?.["death-knight"];
    const die = String(scale?.die ?? "").replace(/^1d/, "d");
    if (/^d(?:6|8|10|12)$/.test(die)) return "1" + die;
    const level = actor.classes?.fighter?.system?.levels ?? 0;
    return level >= 17 ? "1d12" : level >= 11 ? "1d10" : level >= 5 ? "1d8" : "1d6";
}

export function panel(title, text) {
    return `<section style="padding:14px 16px;border:1px solid #9baa91;border-radius:10px;background:linear-gradient(135deg,#202a27,#281e32);color:#ecf3e6;overflow-wrap:anywhere">
        <h2 style="color:#c8deae;border:0;margin:0 0 8px">${escape(title)}</h2><p style="margin:0">${text}</p></section>`;
}

export function offer(actor, title, text, choices, valid) {
    return buttons(promptSession(actor, valid), title, panel(title, text), choices);
}

export function tell(title, body, token) {
    return ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({token: token?.document}),
        content: panel(title, body)
    });
}

export async function animate(item, key, target) {
    const config = item?.flags[cpr]?.config;
    const file = config?.[key]?.trim();
    if (!config?.playAnimation || !target || !globalThis.Sequence || !file ||
        (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
    try {
        await new Sequence().effect().file(file).atLocation(target).scaleToObject(1.4).play();
    } catch (error) {
        console.warn("Machinations could not play a Barrow Guard animation", error);
    }
}

async function commit(sender, actorUuid, operation) {
    const earlier = locks.get(actorUuid) ?? Promise.resolve();
    const task = earlier.catch(() => {}).then(async () => {
        const actor = await fromUuid(actorUuid);
        const item = feature(actor);
        if (!item || !["guard", "shriek", "mortal", "whisper", "summon", "unSummon", "restore", "initiative", "refund", "soul", "dash", "phantom"].includes(operation)) return false;
        if (!ownsActor(sender, actor) && !await confirmGMAction(sender, actor, "Apply the Barrow Guard resource change: " + operation)) return false;
        const {value, spent, max} = item.system.uses;
        const mount = item.system.activities.get(activityIds.summon);
        const reaction = ["guard", "shriek", "mortal"].includes(operation);
        if (reaction && !canReact(actor)) return false;
        if (operation === "shriek" && !feature(actor, castellan)) return false;
        if (operation === "mortal" && !feature(actor, siphoning)) return false;
        if (operation === "whisper" && !feature(actor, siphoning)) return false;
        if (operation === "summon" || operation === "unSummon") {
            const used = mount?.uses.spent ?? 0;
            if (operation === "summon" ? used >= 1 : used < 1) return false;
            await mount.update({"uses.spent": operation === "summon" ? 1 : 0});
            return true;
        }
        if (![value, spent, max].every(Number.isFinite)) return false;
        if (operation === "restore") {
            if (value < 1 || !mount?.uses.spent) return false;
            await item.update({"system.uses.spent": spent + 1, [`system.activities.${mount.id}.uses.spent`]: 0});
            return true;
        }
        let next;
        if (operation === "initiative") {
            if (!feature(actor, necropolis) || value >= 3) return false;
            next = Math.max(0, max - 3);
        } else if (["mortal", "refund"].includes(operation)) {
            if (spent <= 0) return false;
            next = spent - 1;
        } else {
            if (!["soul", "dash", "phantom", "guard", "shriek", "whisper"].includes(operation) || value < 1) return false;
            next = spent + 1;
        }
        await item.update({"system.uses.spent": next});
        if (reaction) {
            try {
                await MidiQOL.setReactionUsed(actor);
            } catch (error) {
                await item.update({"system.uses.spent": spent});
                throw error;
            }
        }
        return true;
    });
    locks.set(actorUuid, task);
    try {
        return await task;
    } finally {
        if (locks.get(actorUuid) === task) locks.delete(actorUuid);
    }
}

export function useResource(actor, operation) {
    const gm = activeGM();
    if (gm && gm.id !== game.user.id) return requestUser(gm.id, "barrowGuard", {actorUuid: actor.uuid, operation});
    return commit(game.user, actor.uuid, operation);
}

export function damage(targets, total, type, item) {
    if (!targets.length || total <= 0) return;
    return MidiQOL.applyTokenDamage([{type, value: total, properties: new Set(["mgc"])}],
        total, new Set(targets), item, new Set(), {forceApply: false});
}

export async function powerSave(item, template, targets, roll, power) {
    const entry = item.system.activities.get(template)?.toObject();
    if (!entry || !targets.length) return;
    const amount = Math.max(0, roll.total + item.actor.system.abilities.con.mod);
    const saveDC = dc(item.actor);
    const settings = MidiQOL.configSettings();
    if (settings.autoCheckSaves === "none") {
        const ability = entry.save.ability[0];
        const blind = settings.rollSavesBlind?.some(key => key === "all" || key === ability);
        const results = {failedSaves: new Set(), saveResults: []};
        for (const target of targets) {
            const userId = utils().socketUtils.firstOwner(target.actor, true) ?? activeGM()?.id;
            if (!userId) continue;
            const [save] = await MidiQOL.socket().executeAsUser("rollAbility", userId, {
                saveDetails: {actorUuid: target.actor.uuid, rollType: "save", rollAbilities: [ability], rollDC: saveDC,
                    isMagicSave: true, isFriendly: false, saveItemUuid: item.uuid},
                displayOptions: {chatMessage: true, fastForward: false, rollMode: blind ? "blindroll" : "gmroll"}
            }) ?? [];
            if (!Number.isFinite(save?.total)) continue;
            results.saveResults.push(save);
            const passed = save.isSuccess ?? save.total >= saveDC;
            if (!passed) results.failedSaves.add(target);
            await damage([target], passed ? Math.floor(amount / 2) : amount, "necrotic", item);
        }
        return results.saveResults.length ? results : undefined;
    }
    entry.save.dc = {calculation: "", formula: String(saveDC)};
    entry.damage.parts[0].custom.formula = String(amount);
    entry.midiProperties.automationOnly = false;
    // Keep the fighter as the save source. Range and sight from the steed are validated before use.
    const synthetic = new CONFIG.Item.documentClass({_id: foundry.utils.randomID(), name: power, type: "feat",
        img: item.img, system: {activities: {[template]: entry}},
        flags: {"midi-qol": {noProvokeReaction: true}}}, {parent: item.actor});
    return MidiQOL.completeActivityUse(synthetic.system.activities.get(template), {
        consume: false, midiOptions: {configureDialog: false, ignoreUserTargets: true,
            targetUuids: targets.map(token => token.document.uuid),
            workflowOptions: {autoRollDamage: "always", autoFastDamage: true, targetConfirmation: "never"}}
    }, {configure: false});
}

function ridersImmune(actor, status) {
    return utils().actorUtils.checkTrait(actor, "ci", status);
}

async function bindSoul(item, source, target) {
    if (ridersImmune(target.actor, "grappled") || target.actor.statuses.has("dead")) return;
    const statuses = ["grappled"];
    if (feature(item.actor, graveLord) && !ridersImmune(target.actor, "restrained")) statuses.push("restrained");
    const existing = target.actor.effects.find(effect => effect.flags[moduleId]?.soulReaper?.source === source.document.uuid);
    const anchor = {source: source.document.uuid, target: target.document.uuid, item: item.uuid, dc: dc(item.actor)};
    const data = {name: "Soul Reaper", img: item.img, origin: item.uuid, description: "", statuses,
        duration: {seconds: 60, startTime: game.time.worldTime}, transfer: false,
        flags: {dae: {stackable: "multi", showIcon: true}, [moduleId]: {soulReaper: anchor},
            [cpr]: {info: {identifier: "grappled", rules: "modern"},
                grapple: {tokenId: source.id}, macros: {midi: {actor: ["grappled"]}},
                embeddedMacros: [{name: "Spectral Shrieking", type: "combat", pass: "turnStart", priority: 50,
                    macro: `await game.modules.get("${moduleId}")?.api?.barrowGuard?.shriek(trigger);`}]}}};
    const effect = await utils().effectUtils.createEffect(target.actor, data, {animate: false});
    if (!effect) return;
    const escapeItem = {
        name: "Escape Soul Reaper", type: "feat", img: item.img,
        system: {identifier: "escape-soul-reaper", activities: {
            [activityIds.escape]: {_id: activityIds.escape, name: "Attempt Escape", type: "utility",
                activation: {type: "action", value: 1}, range: {units: "self"}, target: {affects: {type: "self"}, prompt: false},
                consumption: {spellSlot: false, targets: []}, roll: {prompt: false, visible: false}}
        }},
        flags: {[moduleId]: {soulEscape: effect.uuid},
            [cpr]: {embeddedMacros: [{name: "Escape Soul Reaper", type: "midi-item", pass: "rollFinished", priority: 50,
                macro: `await game.modules.get("${moduleId}")?.api?.barrowGuard?.escapeSoul(workflow);`}]}}
    };
    const [control] = await utils().genericUtils.createEmbeddedDocuments(target.actor, "Item", [escapeItem]);
    if (control) await utils().effectUtils.addDependent(effect, [control]);
    if (existing) await utils().genericUtils.remove(existing);
}

async function soulReaper(workflow) {
    const {item, token} = workflow;
    const [target] = workflow.targets ?? [];
    if (!target?.actor || target === token || !inRange(token, target, 60, true)) return notify("Choose a creature within 60 feet for Soul Reaper.");
    if (!await useResource(item.actor, "soul")) return notify("You have no Draugr Dice left.");
    let result;
    try {
        const roll = await new Roll(draugrDie(item.actor)).evaluate();
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: token.document}), flavor: "Soul Reaper: Draugr Die"});
        void animate(item, "soulAnimation", target);
        result = await powerSave(item, activityIds.soulSave, [target], roll, "Soul Reaper");
    } finally {
        if (!result || result.aborted) await useResource(item.actor, "refund");
    }
    if (result?.saveResults?.length && !result.aborted && result.failedSaves?.has(target)) await bindSoul(item, token, target);
}

async function escapeSoul(workflow) {
    const target = workflow.token;
    const effect = fromUuidSync(workflow.item.flags[moduleId]?.soulEscape ?? "");
    const anchor = effect?.flags[moduleId]?.soulReaper;
    if (workflow.aborted || !target || !anchor || anchor.target !== target.document.uuid ||
        MidiQOL.checkIncapacitated(target.actor, false, false)) return;
    const valid = () => !!fromUuidSync(effect.uuid);
    const skill = await offer(target.actor, "Escape Soul Reaper", `Use your action to attempt a <strong>DC ${anchor.dc}</strong> check.`,
        [["Strength (Athletics)", "ath"], ["Dexterity (Acrobatics)", "acr"], ["Cancel", "cancel"]], valid);
    if (!["ath", "acr"].includes(skill) || !valid()) return;
    const [result] = await target.actor.rollSkill({skill, target: anchor.dc}) ?? [];
    if (result?.total >= anchor.dc && valid()) await utils().genericUtils.remove(effect);
}

async function shriek({entity: effect, token}) {
    const anchor = effect.flags[moduleId]?.soulReaper;
    const source = fromUuidSync(anchor?.source ?? "")?.object;
    const item = fromUuidSync(anchor?.item ?? "");
    if (token?.document.uuid !== anchor?.target || !effect.active || !item || !source || !feature(source.actor, castellan)) return;
    const combat = token.document.combatant?.combat ?? game.combat;
    const round = combat?.round;
    const turn = combat?.turn;
    const valid = () => effect.active && !!fromUuidSync(effect.uuid) && combat?.round === round && combat?.turn === turn;
    const ready = () => valid() && pool(source.actor)?.value > 0 && canReact(source.actor);
    let total = source.actor.system.attributes.prof;
    if (ready() && await offer(source.actor, "Spectral Shrieking",
        `<strong>${escape(token.name)}</strong> is bound by Soul Reaper and takes ${total} Psychic damage. Spend your Reaction and a Draugr Die to add to it?`,
        [["Empower the Shriek", "use"], ["Base Damage Only", "decline"]], ready) === "use" && ready() &&
        await useResource(source.actor, "shriek")) {
        const roll = await new Roll(draugrDie(source.actor)).evaluate();
        total += roll.total;
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: source.document}), flavor: "Spectral Shrieking: Draugr Die"});
    }
    if (!valid()) return;
    void animate(item, "soulAnimation", token);
    await damage([token], total, "psychic", item);
}

function damageTypes(damage) {
    return [...new Set(damage.damageDetail.filter(entry => entry.value > 0 && CONFIG.DND5E.damageTypes[entry.type])
        .map(entry => entry.type))];
}

export function reduceIncoming(damage, rolled, resistance) {
    const starting = Math.max(0, damage.healingAdjustedTotalDamage);
    const typed = resistance && damage.damageDetail.filter(entry => entry.type === resistance && entry.value > 0 && !entry.active?.resistance);
    const typedTotal = typed ? typed.reduce((sum, entry) => sum + entry.value, 0) : 0;
    const resisted = Math.min(starting, Math.floor(typedTotal) - Math.floor(typedTotal / 2));
    const flat = Math.min(starting - resisted, Math.max(0, rolled));
    const saved = resisted + flat;
    if (!saved) return {flat, resisted};
    const adjustment = {type: "none", value: -saved, damage: -saved, active: {multiplier: 1},
        properties: new Set()};
    damage.damageDetail.push(adjustment);
    damage.rawDamageDetail.push({...adjustment});
    const remaining = starting - saved;
    const grant = damage.damageDetail.filter(entry => entry.type === "temphp").reduce((sum, entry) => sum + entry.value, 0);
    const absorbed = Math.min(damage.oldTempHP, remaining);
    damage.newTempHP = Math.floor(Math.max(damage.oldTempHP - absorbed, grant));
    damage.tempDamage = damage.oldTempHP - damage.newTempHP;
    damage.hpDamage = Math.min(damage.oldHP, remaining - absorbed);
    damage.newHP = damage.oldHP - damage.hpDamage;
    damage.totalDamage -= saved;
    damage.healingAdjustedTotalDamage = remaining;
    return {flat, resisted};
}

async function graveGuard({trigger, workflow, ditem}) {
    const target = trigger.targetToken ?? trigger.token;
    const actor = target?.actor;
    const item = feature(actor);
    if (!item || !ditem?.damageDetail || !ditem.rawDamageDetail || ditem.wasHit === false ||
        ditem.targetUuid !== target.document.uuid || guarded.has(ditem)) return;
    const phase = workflow.currentAction;
    const valid = () => !workflow.aborted && workflow.currentAction === phase &&
        ditem.healingAdjustedTotalDamage > 0 && pool(actor)?.value > 0 && canReact(actor);
    if (!valid()) return;
    guarded.add(ditem);
    const types = feature(actor, graveLord) ? damageTypes(ditem) : [];
    const choices = types.length ? types.map(type => [`Resist ${CONFIG.DND5E.damageTypes[type].label} and Use Grave Guard`, type]) :
        [["Use Grave Guard", "use"]];
    choices.push(["Take the Damage", "decline"]);
    const choice = await offer(actor, "Grave Guard",
        `You are about to take <strong>${ditem.healingAdjustedTotalDamage}</strong> damage. Spend your Reaction and a Draugr Die to reduce it by ${draugrDie(actor)} + your Constitution modifier?`
        + (types.length ? " Choose a damage type to gain Resistance to it, including against this damage." : ""), choices, valid);
    if (!valid() || !choices.slice(0, -1).some(([, value]) => value === choice)) return;
    const roll = await new Roll(draugrDie(actor)).evaluate();
    if (!valid() || !await useResource(actor, "guard")) return;
    const resistance = types.includes(choice) ? choice : undefined;
    const {flat, resisted} = reduceIncoming(ditem, roll.total + actor.system.abilities.con.mod, resistance);
    if (resistance) await utils().effectUtils.createEffect(actor, {
        name: "Sepulchral Shield", img: item.img, origin: item.uuid, description: "", transfer: false,
        duration: game.combat?.started ? {} : {seconds: CONFIG.time.roundTime ?? 6},
        changes: [{key: "system.traits.dr.value", mode: 2, value: resistance, priority: 20}],
        flags: {dae: {showIcon: true, stackable: "noneNameOnly", specialDuration: ["turnStart", "combatEnd"]}}
    }, {animate: false});
    void animate(item, "guardAnimation", target);
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: target.document}),
        flavor: `Grave Guard prevented ${flat + resisted} damage.`});
    const attacker = workflow.token;
    if (feature(actor, castellan) && attacker?.actor && attacker.actor !== actor) {
        const reflected = Math.floor((flat + resisted) / 2);
        if (reflected > 0) {
            const pending = retaliation.get(workflow) ?? [];
            pending.push({attacker, reflected, item});
            retaliation.set(workflow, pending);
        }
    }
}

function whisperEligible(messageData) {
    const raw = messageData?.rolls?.[0];
    if (messageData?.blind && !game.user.isGM) return false;
    if (!raw) return true;
    try {
        const roll = typeof raw === "string" ? Roll.fromJSON(raw) : raw instanceof Roll ? raw : Roll.fromData(raw);
        return roll.validD20Roll && roll.isSuccess !== true && (game.user.isGM || roll.options.rollMode !== "blindroll");
    } catch {
        return false;
    }
}

async function whisper({actor, args}) {
    const roll = args?.[0]?.roll;
    if (!roll?.validD20Roll || roll.isSuccess || !pool(actor)?.value ||
        roll.options.rollMode === "blindroll" && !game.user.isGM) return roll;
    const die = await new Roll(draugrDie(actor)).evaluate();
    if (!await useResource(actor, "whisper")) return roll;
    const result = MidiQOL.addRollTo(roll, die);
    if (roll.flags) result.flags = foundry.utils.deepClone(roll.flags);
    return result;
}

function isDead(token) {
    return token?.actor?.statuses.has("dead") || token?.document?.combatant?.defeated === true;
}

function mortalEligible(source, target) {
    const actor = source?.actor;
    const {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    return actor && source !== target && feature(actor, siphoning) && pool(actor)?.spent > 0 && (
        source.document.disposition === FRIENDLY && target.document.disposition === HOSTILE ||
        source.document.disposition === HOSTILE && target.document.disposition === FRIENDLY) &&
        !["construct", "undead"].includes(target.actor.system.details.type?.value) &&
        isDead(target) && inRange(source, target, 30) && canReact(actor);
}

function mortalDeath(target) {
    if (!target?.actor || !isDead(target)) return;
    const key = target.document.uuid;
    const time = Date.now();
    if (time - (deathOffers.get(key) ?? 0) < 5000) return;
    deathOffers.set(key, time);
    for (const [id, when] of deathOffers) if (time - when > 5000) deathOffers.delete(id);
    const actors = new Set();
    for (const doc of target.document.parent.tokens) {
        const source = doc.object;
        if (!mortalEligible(source, target) || actors.has(source.actor.uuid)) continue;
        actors.add(source.actor.uuid);
        const valid = () => mortalEligible(source, target);
        void offer(source.actor, "Mortal Coil",
            `<strong>${escape(target.name)}</strong> has died within 30 feet. Spend your Reaction to regain one Draugr Die?`,
            [["Capture the Soul", "use"], ["Decline", "decline"]], valid).then(async answer => {
            if (answer === "use" && valid() && await useResource(source.actor, "mortal")) {
                await tell("Mortal Coil", "You regain one Draugr Die.", source);
            }
        }).catch(error => console.warn("Machinations could not resolve Mortal Coil", error));
    }
}

async function itemUse(workflow) {
    if (workflow.aborted) return;
    if (workflow.activity.id === activityIds.soul) return soulReaper(workflow);
    if (workflow.activity.id === activityIds.restore) {
        if (!await useResource(workflow.actor, "restore")) return notify("Dark Rider must be expended and you need a Draugr Die to restore it.");
        return tell("Dark Rider", "You spend one Draugr Die and restore the use of Dark Rider.", workflow.token);
    }
    return riderPower(workflow);
}

registerRequest("barrowGuard", (sender, {actorUuid, operation}) => game.user.id === game.users.activeGM?.id && commit(sender, actorUuid, operation));

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api, barrowGuard: {itemUse, graveGuard, shriek, escapeSoul}};
    CONFIG.MachinationsBarrowGuard = {whisper, whisperEligible};
    Hooks.on("midi-qol.RollComplete", async workflow => {
        const pending = retaliation.get(workflow);
        if (!pending) return;
        retaliation.delete(workflow);
        if (!workflow.aborted) {
            for (const {attacker, reflected, item} of pending) await damage([attacker], reflected, "psychic", item);
        }
    });
    Hooks.on("dnd5e.rollInitiative", actor => {
        if (feature(actor, necropolis) && pool(actor)?.value < 3) return useResource(actor, "initiative");
    });
    Hooks.on("createChatMessage", message => {
        if (!authoritative() || !message.getFlag("core", "initiativeRoll")) return;
        const actor = ChatMessage.implementation.getSpeakerActor(message.speaker);
        if (feature(actor, necropolis) && pool(actor)?.value < 3) return useResource(actor, "initiative");
    });
    Hooks.on("updateCombatant", (combatant, changes) => {
        if (changes.defeated === true && authoritative()) mortalDeath(combatant.token?.object);
    });
    Hooks.on("createActiveEffect", effect => {
        if (!authoritative() || !effect.statuses.has("dead") || effect.parent.documentName !== "Actor") return;
        const actor = effect.parent;
        for (const token of actor.getActiveTokens()) mortalDeath(token);
    });
    registerDarkRider();
});
