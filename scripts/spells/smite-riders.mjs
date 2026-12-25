import {sceneFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {applySpellCurse, maximizesHitDice, spellCurseEnabled} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {ask} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {defaultImpact, hitSpellRules, smiteModule, smiteRules, smiteSaveId} from "./smite-rules.mjs?mmm=4f20b322f76d35425579";

let cpr = "chris-premades";
let boneLedger = "boneChillingSmiteExhaustion";
let healingTurns = new WeakMap();
let immunity = (actor, condition) => chrisPremades.utils.actorUtils.checkTrait(actor, "ci", condition);
let escape = value => foundry.utils.escapeHTML(String(value));
let change = (key, value, mode = 0) => ({key, value: String(value), mode, priority: 20});

export function rollSmiteImpact(workflow, plan) {
    return new CONFIG.Dice.DamageRoll(plan.formula, workflow.activity.getRollData(), {
        type: plan.type, isCritical: plan.critical, properties: ["mgc", "spell"],
        flavor: hitSpellRules[plan.key].name
    }).evaluate();
}

async function playImpact(spell, target) {
    let config = spell.flags?.[cpr]?.config ?? {};
    if (config.playAnimation === false || !globalThis.Sequence) return;
    let asset = String(config.impactAnimation ?? defaultImpact).trim();
    if (!asset || asset.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(asset)) return;
    try {
        await new Sequence().effect().file(asset).atLocation(target).scaleToObject(1.45).play();
    } catch (error) {
        console.warn("Machinations could not play the smite animation", error);
    }
}

function saveDC(plan) {
    let activity = plan.spell.system.activities.get(smiteSaveId);
    let actor = plan.spell.actor;
    return activity?.save?.dc.value ?? actor.system.abilities?.[plan.spell.abilityMod]?.dc ??
        actor.system.attributes?.spell?.dc;
}

async function failedSave(plan) {
    let definition = plan.spell.system.activities.get(smiteSaveId)?.toObject();
    let dc = saveDC(plan);
    if (!definition || !Number.isFinite(dc)) return false;
    if (MidiQOL.configSettings().autoCheckSaves === "none") {
        let [ability] = definition.save.ability;
        return rollTargetSave(plan, dc, ability);
    }
    definition.save.dc = {calculation: "", formula: String(dc)};
    definition.midiProperties = {...definition.midiProperties, magicEffect: true, automationOnly: false};
    let flags = {"midi-qol": {noProvokeReaction: true}};
    if (plan.key === "boneChillingSmite" && spellCurseEnabled(plan.spell)) flags[smiteModule] = {spellCurseSave: true};
    let save = new CONFIG.Item.documentClass({
        _id: foundry.utils.randomID(), name: definition.name, type: "feat", img: plan.spell.img,
        system: {activities: {[smiteSaveId]: definition}}, flags
    }, {parent: plan.spell.actor});
    let activity = save.system.activities.get(smiteSaveId);
    let result = await MidiQOL.completeActivityUse(activity, {
        consume: false, scaling: false, concentration: {begin: false},
        midiOptions: {configureDialog: false, ignoreUserTargets: true, targetUuids: [plan.target.document.uuid],
            workflowOptions: {autoRollDamage: "always", autoFastDamage: true}}
    }, {configure: false});
    if (!result || result.aborted || !result.tokenSaves?.[plan.target.document.uuid]) return false;
    return Array.from(result.failedSaves ?? []).some(token => token.document?.uuid === plan.target.document.uuid);
}

async function rollTargetSave(plan, dc, ability) {
    let settings = MidiQOL.configSettings();
    let victim = plan.target.actor;
    let owner = chrisPremades.utils.socketUtils.firstOwner(victim);
    let user = owner?.active ? owner : game.users.activeGM;
    if (!user) return false;
    let blind = settings.rollSavesBlind?.some(key => key === "all" || key === ability);
    let rolls = await MidiQOL.socket().executeAsUser("rollAbility", user.id, {
        saveDetails: {actorUuid: victim.uuid, rollType: "save", rollAbilities: [ability], rollDC: dc,
            isMagicSave: true, isFriendly: false, saveItemUuid: plan.spell.uuid},
        displayOptions: {chatMessage: true, fastForward: false, rollMode: blind ? "blindroll" : "gmroll"}
    });
    let roll = rolls?.[0];
    if (typeof roll?.isSuccess === "boolean") return !roll.isSuccess;
    return Number.isFinite(roll?.total) && roll.total < dc;
}

function duration(plan, special) {
    let seconds = plan.spell.system.duration.units === "minute" ? Number(plan.spell.system.duration.value || 1) * 60 : 60;
    let combat = game.combat;
    if (special) return combat?.started ? {} :
        {seconds: CONFIG.time.roundTime || 6, startTime: game.time.worldTime};
    return combat?.started
        ? {rounds: Math.ceil(seconds / (CONFIG.time.roundTime || 6)), startRound: combat.round,
            startTurn: combat.turn, combat: combat.id}
        : {seconds, startTime: game.time.worldTime};
}

function overtime(name, dc, ability, {formula, type} = {}) {
    let fields = [
        `turn=${formula ? "start" : "end"}`, "allowIncapacitated=true", "rollType=save",
        `saveAbility=${ability}`, `saveDC=${dc}`, "saveMagic=true", "saveCount=1-", `name=${name}`
    ];
    if (formula) fields.push("damageBeforeSave=true", "saveDamage=fulldamage", `damageRoll=${formula}`, `damageType=${type}`);
    else fields.push("saveDamage=nodamage");
    return change("flags.midi-qol.OverTime", fields.join(","));
}

async function effect(plan, {actor = plan.target.actor, statuses = [], changes = [],
    special, extra = {}, concentration = false} = {}) {
    if (statuses.some(status => immunity(actor, status))) return;
    let flags = {[smiteModule]: extra};
    if (special) flags.dae = {specialDuration: [special]};
    let data = {
        name: smiteRules[plan.key].name, img: plan.spell.img, origin: plan.spell.uuid,
        description: "", duration: duration(plan, special), statuses, changes, flags
    };
    if (plan.key === "wiltingSmite") applySpellCurse(plan.spell, data);
    return chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false, concentrationItem: concentration ? plan.spell : undefined});
}

async function repeatCondition(plan, status, ability) {
    let dc = saveDC(plan);
    if (!Number.isFinite(dc)) return;
    await effect(plan, {statuses: [status], changes: [overtime(smiteRules[plan.key].name, dc, ability)]});
}

async function serpentSting(plan) {
    let victim = plan.target.actor;
    if (immunity(victim, "poisoned")) return;
    let dc = saveDC(plan);
    let template = plan.spell.effects.find(entry => !entry.transfer && entry.statuses.has("poisoned"));
    if (!template || !Number.isFinite(dc)) return;
    let data = template.toObject();
    data.origin = plan.spell.uuid;
    data.duration = duration(plan);
    for (let entry of data.changes) {
        if (entry.key === "flags.midi-qol.OverTime") entry.value = entry.value.replace("@attributes.spell.dc", String(dc));
    }
    await chrisPremades.utils.effectUtils.createEffect(victim, data, {animate: false});
}

async function reveal(plan) {
    let revealing = plan.key === "shiningSmite";
    let changes = [
        change("system.traits.ci.value", "invisible", 2),
        change(revealing ? "ATL.light.bright" : "ATL.light.dim", "5", 4)
    ];
    if (revealing) changes.push(change("flags.midi-qol.grants.advantage.attack.all", "1"));
    await effect(plan, {changes, concentration: true});
}

async function thunderPush(source, target) {
    if (!source || source.document.parent !== target.document.parent || canvas.scene !== target.document.parent) return;
    let dx = target.center.x - source.center.x;
    let dy = target.center.y - source.center.y;
    let length = Math.hypot(dx, dy);
    if (!length) return;
    let pixelsPerUnit = canvas.dimensions.size / canvas.dimensions.distance;
    for (let distance = 10; distance > 0; distance -= 5) {
        let scale = sceneFeet(canvas.scene, distance) * pixelsPerUnit / length;
        let x = target.document.x + dx * scale;
        let y = target.document.y + dy * scale;
        let point = canvas.grid.getSnappedPoint({x, y}, {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
        let center = {x: point.x + target.w / 2, y: point.y + target.h / 2};
        if (target.checkCollision(center, {origin: target.center, type: "move", mode: "any"})) continue;
        if (point.x === target.document.x && point.y === target.document.y) continue;
        let waypoint = {...point, elevation: target.document.elevation, action: "displace"};
        await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(target.document.parent, "Token", [{_id: target.id}], {
            movement: {[target.id]: {waypoints: [waypoint], autoRotate: false, showRuler: false}}
        });
        return;
    }
}

async function banish(workflow, plan) {
    let damage = workflow.damageList?.find(entry =>
        entry.tokenUuid === plan.target.document.uuid || entry.tokenId === plan.target.id);
    let hp = plan.separate ? plan.target.actor.system.attributes.hp.value
        : damage?.newHP ?? plan.target.actor.system.attributes.hp.value;
    if (hp > 50 || !await failedSave(plan)) return;
    let doc = plan.target.document;
    let applied = await effect(plan, {statuses: ["incapacitated"],
        changes: [change("flags.midi-qol.neverTarget", true, 5)], concentration: true,
        extra: {banished: {uuid: doc.uuid, hidden: doc.hidden}}
    });
    if (applied && !doc.hidden) await chrisPremades.utils.genericUtils.update(doc, {hidden: true}, {}, true);
}

async function restoreBanished(effect) {
    let data = effect.flags?.[smiteModule]?.banished;
    if (!data || data.hidden || !game.users.activeGM?.isSelf) return;
    let token = await fromUuid(data.uuid);
    if (!token?.hidden) return;
    if (token.actor?.effects.some(entry => entry.flags?.[smiteModule]?.banished?.uuid === data.uuid)) return;
    await token.update({hidden: false});
}

async function boneChill(workflow, plan) {
    let victim = plan.target.actor;
    let dc = saveDC(plan);
    if (!Number.isFinite(dc) || immunity(victim, "exhaustion") || !await failedSave(plan)) return;
    let total = victim.system.attributes.exhaustion;
    let maximum = CONFIG.DND5E.conditionTypes.exhaustion.levels;
    let template = plan.spell.effects.find(entry => entry.flags?.[cpr]?.info?.identifier === boneLedger);
    if (!template || !Number.isFinite(total) || total >= maximum) return;
    let data = template.toObject();
    let id = foundry.utils.randomID();
    let ledger = victim.flags[cpr]?.[boneLedger];
    data._id = id;
    data.origin = plan.spell.uuid;
    data.duration = duration(plan);
    data.flags[cpr].boneChillingSmite = {dc, targetUuid: plan.target.document.uuid};
    applySpellCurse(plan.spell, data);
    data.changes = [change("flags.dae.onUpdateTarget", [plan.spell.uuid, plan.target.document.uuid,
        workflow.token?.document.uuid ?? "", workflow.actor.uuid, boneLedger, "ItemMacro",
        "system.attributes.exhaustion", `smiteEffectId=${id}`].join(","))];
    let generic = chrisPremades.utils.genericUtils;
    let [applied] = await generic.createEmbeddedDocuments(victim, "ActiveEffect", [data], {keepId: true});
    if (!applied) return;
    try {
        await generic.update(victim, {"system.attributes.exhaustion": total + 1,
            [`flags.${cpr}.${boneLedger}`]: {id, levels: Math.min(total, ledger?.levels ?? 0) + 1}});
    } catch (error) {
        if (victim.flags[cpr]?.[boneLedger]?.id !== id) await generic.remove(applied);
        throw error;
    }
    if (ledger?.id) {
        let previous = victim.effects.get(ledger.id);
        if (previous && previous.id !== id) await generic.remove(previous);
    }
    if (total + 1 >= maximum) {
        await ChatMessage.implementation.create({
            whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id),
            content: `<p>${escape(victim.name)} reached ${maximum} Exhaustion from Bone-Chilling Smite. Resolve death manually.</p>`
        });
    }
}

async function spellOrigin(entry) {
    for (let ref of [entry.flags?.dnd5e?.dependentOn, entry.flags?.[cpr]?.concentrationEffectUuid, entry.origin]) {
        if (!ref) continue;
        let document = await fromUuid(ref);
        if (document?.documentName === "ActiveEffect") {
            let source = document.origin ? await fromUuid(document.origin) : null;
            let item = source?.item ?? source;
            if (item?.type === "spell") return {item, parent: document};
        }
        let item = document?.item ?? document;
        if (item?.type === "spell") return {item, parent: null};
    }
}

async function supernal(workflow, plan) {
    let target = plan.target.actor;
    let scoped = new Map();
    for (let candidate of target.effects) {
        if (!candidate.active || candidate.transfer) continue;
        let origin = await spellOrigin(candidate);
        if (!origin) continue;
        let ownConcentration = candidate.statuses.has("concentrating");
        let level = chrisPremades.utils.effectUtils.getCastLevel(candidate) ??
            (origin.parent && chrisPremades.utils.effectUtils.getCastLevel(origin.parent)) ?? origin.item.system.level;
        let document = origin.parent?.parent === target ? origin.parent : candidate;
        let existing = scoped.get(document.id);
        if (!existing || ownConcentration) scoped.set(document.id, {document, level, ownConcentration, spell: origin.item.name});
    }
    let gm = game.users.activeGM;
    if (!gm || !scoped.size) return;
    let rows = [...scoped.values()];
    let choice = await ask({userId: gm.id, actorName: target.name, valid: () => !workflow.aborted, fallback: false}, {
        title: "Supernal Smite — Review Spell Effects",
        content: `<div style="padding:14px;border:1px solid #bc9757;border-radius:10px;background:#22273b;color:#ffedca">
            <h3 style="border:0;color:#ffdc93">Shatter the Magic</h3>
            <p>Review spell effects on ${escape(target.name)}. Checked concentration and spells of level 3 or lower end. Higher-level spells require a spellcasting ability check.</p>
            <p>A listed level may be the spell's base level. Confirm the cast level before selecting an effect and resolve effects with unidentified origins manually.</p></div>`,
        inputs: [["checkbox", rows.map(({document, level, spell, ownConcentration}) => ({
            label: escape(`${document.name} (${spell}, ${ownConcentration ? "concentration" : `level ${level}`})`),
            name: document.id, options: {isChecked: false}
        })), {displayAsRows: true}],
        ["number", rows.filter(row => !row.ownConcentration).map(({document, level}) => ({
            label: escape(`Cast level for ${document.name}`), name: `level-${document.id}`, options: {currentValue: level}
        })), {displayAsRows: true}]], buttons: "okCancel"
    });
    if (!choice?.buttons || choice.buttons === "cancel") return;
    let ability = plan.activity?.spellcastingAbility ?? workflow.actor.system.attributes.spellcasting;
    for (let [id, entry] of scoped) {
        if (!choice[id] || !target.effects.has(id)) continue;
        let level = Number(choice[`level-${id}`] ?? entry.level);
        if (!entry.ownConcentration && (!Number.isInteger(level) || level < 0 || level > 9)) continue;
        if (!entry.ownConcentration && level > 3) {
            if (!ability) continue;
            let dc = 10 + level;
            let rolls = await workflow.actor.rollAbilityCheck({ability, target: dc}, {configure: true});
            if (!rolls?.[0] || rolls[0].isSuccess === false || rolls[0].total < dc) continue;
        }
        await chrisPremades.utils.genericUtils.remove(entry.document);
    }
}

export async function healFromSplattering(workflow, turn) {
    let actor = workflow.actor;
    let splatter = actor.effects?.find(entry => entry.active && entry.flags?.[smiteModule]?.splattering);
    let data = splatter?.flags[smiteModule].splattering;
    if (!data || turn && (data.turn === turn || healingTurns.get(actor) === turn)) return;
    if (turn) {
        healingTurns.set(actor, turn);
        try {
            await splatter.update({[`flags.${smiteModule}.splattering.turn`]: turn});
        } catch (error) {
            if (healingTurns.get(actor) === turn) healingTurns.delete(actor);
            throw error;
        }
    }
    let roll = await new CONFIG.Dice.DamageRoll(data.formula, {}, {type: "healing"})
        .evaluate({maximize: maximizesHitDice(actor)});
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token, actor}),
        flavor: "Splattering Smite — Healing"});
    if (workflow.token) await MidiQOL.applyTokenDamage([{type: "healing", value: roll.total, properties: new Set(["spell"])}],
        roll.total, new Set([workflow.token]), workflow.item, new Set(), {workflow});
}

export async function applySmiteRider(workflow, plan, ownTurn, turn) {
    let target = plan.target.actor;
    let {effectUtils} = chrisPremades.utils;
    if (plan.key !== "serpentSting" || (!plan.spell.flags.autoanimations?.isEnabled && !plan.target.document.hidden &&
        !workflow.token?.document.hidden && !workflow.chatCard?.blind && !workflow.chatCard?.whisper?.length)) {
        void playImpact(plan.spell, plan.target);
    }
    switch (plan.key) {
        case "serpentSting":
            await serpentSting(plan);
            break;
        case "searingSmite": {
            let dc = saveDC(plan);
            if (Number.isFinite(dc)) await effect(plan, {changes: [
                overtime("Searing Smite", dc, "con", {formula: plan.formula.replaceAll("[fire]", ""), type: "fire"})
            ]});
            break;
        }
        case "wrathfulSmite":
            if (await failedSave(plan)) await repeatCondition(plan, "frightened", "wis");
            break;
        case "blindingSmite":
            await repeatCondition(plan, "blinded", "con");
            break;
        case "thunderousSmite":
            if (await failedSave(plan)) {
                await thunderPush(workflow.token, plan.target);
                if (!immunity(target, "prone")) await effectUtils.applyConditions(target, ["prone"]);
            }
            break;
        case "staggeringSmite":
            if (await failedSave(plan)) await effect(plan, {statuses: ["stunned"], special: "turnEndSource"});
            break;
        case "brandingSmite":
        case "shiningSmite":
            await reveal(plan);
            break;
        case "wiltingSmite":
            await effect(plan, {special: "turnStartSource", changes: [
                ...Object.keys(CONFIG.DND5E.damageTypes).map(type => change("system.traits.dr.value", `-${type}`, 2)),
                change("system.traits.dr.custom", "", 5)
            ]});
            break;
        case "banishingSmite":
            await banish(workflow, plan);
            break;
        case "boneChillingSmite":
            await boneChill(workflow, plan);
            break;
        case "supernalSmite":
            await supernal(workflow, plan);
            break;
        case "splatteringSmite":
            await effect(plan, {actor: workflow.actor, concentration: true,
                extra: {splattering: {formula: plan.formula, turn: ""}}});
            if (ownTurn) await healFromSplattering(workflow, turn);
            break;
    }
}

Hooks.on("deleteActiveEffect", effect => {
    if (effect.flags?.[smiteModule]?.banished) {
        void restoreBanished(effect).catch(error => console.error("Machinations could not return the banished token", error));
    }
});
