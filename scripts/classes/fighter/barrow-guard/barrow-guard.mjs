import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {registerDarkRider, riderPower} from "./dark-rider.mjs?mmm=2fbf96c57a942fd1079a";
import {activityIds, animate, authoritative, canReact, castellan, cpr, damage, dc, draugrDie,
    escape, feature, graveLord, inRange, moduleId, necropolis, notify, offer, pool, powerSave, siphoning,
    tell, useResource, utils} from "./draugr-dice.mjs?mmm=2fbf96c57a942fd1079a";

let guarded = new WeakSet();
let deathOffers = new Map();
let retaliation = new WeakMap();
let finished = new WeakSet();

function ridersImmune(actor, status) {
    return utils().actorUtils.checkTrait(actor, "ci", status);
}

async function bindSoul(item, source, target) {
    if (ridersImmune(target.actor, "grappled") || target.actor.statuses.has("dead")) return;
    let statuses = ["grappled"];
    if (feature(item.actor, graveLord) && !ridersImmune(target.actor, "restrained")) statuses.push("restrained");
    let existing = target.actor.effects.find(effect => effect.flags[moduleId]?.soulReaper?.source === source.document.uuid);
    let anchor = {source: source.document.uuid, target: target.document.uuid, item: item.uuid, dc: dc(item.actor)};
    let data = {name: "Soul Reaper", img: item.img, origin: item.uuid, description: "", statuses,
        duration: {seconds: 60, startTime: game.time.worldTime}, transfer: false,
        flags: {dae: {stackable: "multi", showIcon: true}, [moduleId]: {soulReaper: anchor},
            [cpr]: {info: {identifier: "grappled", rules: "modern"},
                grapple: {tokenId: source.id}, macros: {midi: {actor: ["grappled"]}, combat: ["mmmSoulReaperBound"]}}}};
    let effect = await utils().effectUtils.createEffect(target.actor, data, {animate: false});
    if (!effect) return;
    let escapeItem = {
        name: "Escape Soul Reaper", type: "feat", img: item.img,
        system: {identifier: "escape-soul-reaper", activities: {
            [activityIds.escape]: {_id: activityIds.escape, name: "Attempt Escape", type: "utility",
                activation: {type: "action", value: 1}, range: {units: "self"}, target: {affects: {type: "self"}, prompt: false},
                consumption: {spellSlot: false, targets: []}, roll: {prompt: false, visible: false}}
        }},
        flags: {[moduleId]: {soulEscape: effect.uuid},
            [cpr]: {macros: {midi: {item: ["mmmEscapeSoulReaper"]}}}}
    };
    let [control] = await utils().genericUtils.createEmbeddedDocuments(target.actor, "Item", [escapeItem]);
    if (control) await utils().effectUtils.addDependent(effect, [control]);
    if (existing) await utils().genericUtils.remove(existing);
}

async function soulReaper(workflow) {
    let {item, token} = workflow;
    let [target] = workflow.targets ?? [];
    if (!target?.actor || target === token || !inRange(token, target, 60, true)) return notify("Choose a creature within 60 feet for Soul Reaper.");
    if (!await useResource(item.actor, "soul")) return notify("You have no Draugr Dice left.");
    let result;
    try {
        let roll = await new Roll(draugrDie(item.actor)).evaluate();
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: token.document}), flavor: "Soul Reaper: Draugr Die"});
        void animate(item, "soulAnimation", target);
        result = await powerSave(item, activityIds.soulSave, [target], roll, "Soul Reaper");
    } finally {
        if (!result || result.aborted) await useResource(item.actor, "refund");
    }
    if (result?.saveResults?.length && !result.aborted && result.failedSaves?.has(target)) await bindSoul(item, token, target);
}

async function escapeSoul(workflow) {
    let target = workflow.token;
    let effect = fromUuidSync(workflow.item.flags[moduleId]?.soulEscape ?? "");
    let anchor = effect?.flags[moduleId]?.soulReaper;
    if (workflow.aborted || !target || !anchor || anchor.target !== target.document.uuid ||
        MidiQOL.checkIncapacitated(target.actor, false, false)) return;
    let valid = () => !!fromUuidSync(effect.uuid);
    let skill = await offer(target.actor, "Escape Soul Reaper", `Use your action to attempt a <strong>DC ${anchor.dc}</strong> check.`,
        [["Strength (Athletics)", "ath"], ["Dexterity (Acrobatics)", "acr"], ["Cancel", "cancel"]], valid);
    if (!["ath", "acr"].includes(skill) || !valid()) return;
    let [result] = await target.actor.rollSkill({skill, target: anchor.dc}) ?? [];
    if (result?.total >= anchor.dc && valid()) await utils().genericUtils.remove(effect);
}

async function shriek({entity: effect, token}) {
    let anchor = effect.flags[moduleId]?.soulReaper;
    let source = fromUuidSync(anchor?.source ?? "")?.object;
    let item = fromUuidSync(anchor?.item ?? "");
    if (token?.document.uuid !== anchor?.target || !effect.active || !item || !source || !feature(source.actor, castellan)) return;
    let combat = token.document.combatant?.combat ?? game.combat;
    let round = combat?.round;
    let turn = combat?.turn;
    let valid = () => effect.active && !!fromUuidSync(effect.uuid) && combat?.round === round && combat?.turn === turn;
    let ready = () => valid() && pool(source.actor)?.value > 0 && canReact(source.actor);
    let total = source.actor.system.attributes.prof;
    if (ready() && await offer(source.actor, "Spectral Shrieking",
        `<strong>${escape(token.name)}</strong> is bound by Soul Reaper and takes ${total} Psychic damage. Spend your Reaction and a Draugr Die to add to it?`,
        [["Empower the Shriek", "use"], ["Base Damage Only", "decline"]], ready) === "use" && ready() &&
        await useResource(source.actor, "shriek")) {
        let roll = await new Roll(draugrDie(source.actor)).evaluate();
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
    let starting = Math.max(0, damage.healingAdjustedTotalDamage);
    let typed = resistance && damage.damageDetail.filter(entry => entry.type === resistance && entry.value > 0 && !entry.active?.resistance);
    let typedTotal = typed ? typed.reduce((sum, entry) => sum + entry.value, 0) : 0;
    let resisted = Math.min(starting, Math.floor(typedTotal) - Math.floor(typedTotal / 2));
    let flat = Math.min(starting - resisted, Math.max(0, rolled));
    let saved = resisted + flat;
    if (!saved) return {flat, resisted};
    let adjustment = {type: "none", value: -saved, damage: -saved, active: {multiplier: 1},
        properties: new Set()};
    damage.damageDetail.push(adjustment);
    damage.rawDamageDetail.push({...adjustment});
    let remaining = starting - saved;
    let grant = damage.damageDetail.filter(entry => entry.type === "temphp").reduce((sum, entry) => sum + entry.value, 0);
    let absorbed = Math.min(damage.oldTempHP, remaining);
    damage.newTempHP = Math.floor(Math.max(damage.oldTempHP - absorbed, grant));
    damage.tempDamage = damage.oldTempHP - damage.newTempHP;
    damage.hpDamage = Math.min(damage.oldHP, remaining - absorbed);
    damage.newHP = damage.oldHP - damage.hpDamage;
    damage.totalDamage -= saved;
    damage.healingAdjustedTotalDamage = remaining;
    return {flat, resisted};
}

async function graveGuard({trigger, workflow, ditem}) {
    let target = trigger.targetToken ?? trigger.token;
    let actor = target?.actor;
    let item = feature(actor);
    if (!item || !ditem?.damageDetail || !ditem.rawDamageDetail || (workflow.activity?.hasAttack && ditem.wasHit === false) ||
        ditem.targetUuid !== target.document.uuid || guarded.has(ditem)) return;
    let phase = workflow.currentAction;
    let valid = () => !workflow.aborted && workflow.currentAction === phase &&
        ditem.healingAdjustedTotalDamage > 0 && pool(actor)?.value > 0 && canReact(actor);
    if (!valid()) return;
    guarded.add(ditem);
    let types = feature(actor, graveLord) ? damageTypes(ditem) : [];
    let choices = types.length ? types.map(type => [`Resist ${CONFIG.DND5E.damageTypes[type].label} and Use Grave Guard`, type]) :
        [["Use Grave Guard", "use"]];
    choices.push(["Take the Damage", "decline"]);
    let choice = await offer(actor, "Grave Guard",
        `You are about to take <strong>${ditem.healingAdjustedTotalDamage}</strong> damage. Spend your Reaction and a Draugr Die to reduce it by ${draugrDie(actor)} + your Constitution modifier?`
        + (types.length ? " Choose a damage type to gain Resistance to it, including against this damage." : ""), choices, valid);
    if (!valid() || !choices.slice(0, -1).some(([, value]) => value === choice)) return;
    let roll = await new Roll(draugrDie(actor)).evaluate();
    if (!valid() || !await useResource(actor, "guard")) return;
    let resistance = types.includes(choice) ? choice : undefined;
    let {flat, resisted} = reduceIncoming(ditem, roll.total + actor.system.abilities.con.mod, resistance);
    if (resistance) await utils().effectUtils.createEffect(actor, {
        name: "Sepulchral Shield", img: item.img, origin: item.uuid, description: "", transfer: false,
        duration: game.combat?.started ? {} : {seconds: CONFIG.time.roundTime ?? 6},
        changes: [{key: "system.traits.dr.value", mode: 2, value: resistance, priority: 20}],
        flags: {dae: {showIcon: true, stackable: "noneNameOnly", specialDuration: ["turnStart", "combatEnd"]}}
    }, {animate: false});
    void animate(item, "guardAnimation", target);
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: target.document}),
        flavor: `Grave Guard prevented ${flat + resisted} damage.`});
    let attacker = workflow.token;
    if (feature(actor, castellan) && attacker?.actor && attacker.actor !== actor) {
        let reflected = Math.floor((flat + resisted) / 2);
        if (reflected > 0) {
            let pending = retaliation.get(workflow) ?? [];
            pending.push({attacker, reflected, item});
            retaliation.set(workflow, pending);
        }
    }
}

function whisperEligible(messageData) {
    let raw = messageData?.rolls?.[0];
    if (messageData?.blind && !game.user.isGM) return false;
    if (!raw) return true;
    try {
        let roll = typeof raw === "string" ? Roll.fromJSON(raw) : raw instanceof Roll ? raw : Roll.fromData(raw);
        return roll.validD20Roll && roll.isSuccess !== true && (game.user.isGM || roll.options.rollMode !== "blindroll");
    } catch {
        return false;
    }
}

async function whisper({actor, args}) {
    let roll = args?.[0]?.roll;
    if (!roll?.validD20Roll || roll.isSuccess || !pool(actor)?.value ||
        roll.options.rollMode === "blindroll" && !game.user.isGM) return roll;
    let die = await new Roll(draugrDie(actor)).evaluate();
    if (!await useResource(actor, "whisper")) return roll;
    let result = MidiQOL.addRollTo(roll, die);
    if (roll.flags) result.flags = foundry.utils.deepClone(roll.flags);
    return result;
}

function isDead(token) {
    return token?.actor?.statuses.has("dead") || token?.document?.combatant?.defeated === true;
}

function mortalEligible(source, target) {
    let actor = source?.actor;
    let {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    return actor && source !== target && feature(actor, siphoning) && pool(actor)?.spent > 0 && (
        source.document.disposition === FRIENDLY && target.document.disposition === HOSTILE ||
        source.document.disposition === HOSTILE && target.document.disposition === FRIENDLY) &&
        !["construct", "undead"].includes(target.actor.system.details.type?.value) &&
        isDead(target) && inRange(source, target, 30) && canReact(actor);
}

function mortalDeath(target) {
    if (!target?.actor || !isDead(target)) return;
    let key = target.document.uuid;
    let time = Date.now();
    if (time - (deathOffers.get(key) ?? 0) < 5000) return;
    deathOffers.set(key, time);
    for (let [id, when] of deathOffers) if (time - when > 5000) deathOffers.delete(id);
    let actors = new Set();
    for (let doc of target.document.parent.tokens) {
        let source = doc.object;
        if (!mortalEligible(source, target) || actors.has(source.actor.uuid)) continue;
        actors.add(source.actor.uuid);
        let valid = () => mortalEligible(source, target);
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
    if (workflow.aborted || finished.has(workflow)) return;
    finished.add(workflow);
    if (workflow.activity.id === activityIds.soul) return soulReaper(workflow);
    if (workflow.activity.id === activityIds.restore) {
        if (!await useResource(workflow.actor, "restore")) return notify("Dark Rider must be expended and you need a Draugr Die to restore it.");
        return tell("Dark Rider", "You spend one Draugr Die and restore the use of Dark Rider.", workflow.token);
    }
    return riderPower(workflow);
}

registerItemMacros({
    identifier: "mmmBarrowGuardDeathKnight", name: "Death Knight",
    midi: {
        item: [{pass: "rollFinished", priority: 50, macro: async ({workflow}) => { await itemUse(workflow); }}],
        actor: [{pass: "targetApplyDamage", priority: 65, macro: graveGuard}]
    }
});
registerItemMacros({
    identifier: "mmmSoulReaperBound", name: "Spectral Shrieking",
    combat: [{pass: "turnStart", priority: 50, macro: ({trigger}) => shriek(trigger)}]
});
registerItemMacros({
    identifier: "mmmEscapeSoulReaper", name: "Escape Soul Reaper",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: async ({workflow}) => { await escapeSoul(workflow); }}]}
});

Hooks.once("ready", () => {
    let module = game.modules.get(moduleId);
    module.api = {...module.api, barrowGuard: {itemUse, graveGuard, shriek, escapeSoul}};
    CONFIG.MachinationsBarrowGuard = {whisper, whisperEligible};
    Hooks.on("midi-qol.RollComplete", async workflow => {
        let pending = retaliation.get(workflow);
        if (!pending) return;
        retaliation.delete(workflow);
        if (!workflow.aborted) {
            for (let {attacker, reflected, item} of pending) await damage([attacker], reflected, "psychic", item);
        }
    });
    Hooks.on("dnd5e.rollInitiative", actor => {
        if (feature(actor, necropolis) && pool(actor)?.value < 3) return useResource(actor, "initiative");
    });
    Hooks.on("createChatMessage", message => {
        if (!authoritative() || !message.getFlag("core", "initiativeRoll")) return;
        let actor = ChatMessage.implementation.getSpeakerActor(message.speaker);
        if (feature(actor, necropolis) && pool(actor)?.value < 3) return useResource(actor, "initiative");
    });
    Hooks.on("updateCombatant", (combatant, changes) => {
        if (changes.defeated === true && authoritative()) mortalDeath(combatant.token?.object);
    });
    Hooks.on("createActiveEffect", effect => {
        if (!authoritative() || !effect.statuses.has("dead") || effect.parent.documentName !== "Actor") return;
        let actor = effect.parent;
        for (let token of actor.getActiveTokens()) mortalDeath(token);
    });
    registerDarkRider();
});
