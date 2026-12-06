import {ask} from "./prompts.mjs";
import {defaultImpact, smiteModule, smiteRules, smiteSaveId} from "./smite-rules.mjs";

const cpr = "chris-premades";
const boneLedger = "boneChillingSmiteExhaustion";
const immunity = (actor, condition) => chrisPremades.utils.actorUtils.checkTrait(actor, "ci", condition);
const escape = value => foundry.utils.escapeHTML(String(value));
const change = (key, value, mode = 0) => ({key, value: String(value), mode, priority: 20});

export function rollSmiteImpact(workflow, plan) {
    return new CONFIG.Dice.DamageRoll(plan.formula, workflow.activity.getRollData(), {
        type: plan.type, isCritical: plan.critical, properties: ["mgc", "spell"],
        flavor: smiteRules[plan.key].name
    }).evaluate();
}

async function playImpact(spell, target) {
    const config = spell.flags?.[cpr]?.config ?? {};
    if (config.playAnimation === false || !globalThis.Sequence) return;
    const asset = String(config.impactAnimation ?? defaultImpact).trim();
    if (!asset || asset.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(asset)) return;
    try {
        await new Sequence().effect().file(asset).atLocation(target).scaleToObject(1.45).play();
    } catch (error) {
        console.warn("Machinations could not play the smite animation", error);
    }
}

function saveDC(plan) {
    const activity = plan.spell.system.activities.get(smiteSaveId);
    const actor = plan.spell.actor;
    return activity?.save?.dc.value ?? actor.system.abilities?.[plan.spell.abilityMod]?.dc ??
        actor.system.attributes?.spell?.dc;
}

async function failedSave(plan) {
    const definition = plan.spell.system.activities.get(smiteSaveId)?.toObject();
    const dc = saveDC(plan);
    if (!definition || !Number.isFinite(dc)) return false;
    definition.save.dc = {calculation: "", formula: String(dc)};
    definition.midiProperties = {...definition.midiProperties, magicEffect: true, automationOnly: false};
    const save = new CONFIG.Item.documentClass({
        _id: foundry.utils.randomID(), name: definition.name, type: "feat", img: plan.spell.img,
        system: {activities: {[smiteSaveId]: definition}}, flags: {"midi-qol": {noProvokeReaction: true}}
    }, {parent: plan.spell.actor});
    const activity = save.system.activities.get(smiteSaveId);
    const result = await MidiQOL.completeActivityUse(activity, {
        consume: false, scaling: false, concentration: {begin: false},
        midiOptions: {configureDialog: false, ignoreUserTargets: true, targetUuids: [plan.target.document.uuid],
            workflowOptions: {autoRollDamage: "always", autoFastDamage: true}}
    }, {configure: false});
    if (!result || result.aborted) return false;
    return Array.from(result.failedSaves ?? []).some(token => token.document?.uuid === plan.target.document.uuid);
}

async function failedBoneSave(plan, dc) {
    const settings = MidiQOL.configSettings();
    if (settings.autoCheckSaves !== "none") return failedSave(plan);
    // Midi initially marks every save target as failed when it isn't checking saves.
    const victim = plan.target.actor;
    const owner = chrisPremades.utils.socketUtils.firstOwner(victim);
    const user = owner?.active ? owner : game.users.activeGM;
    if (!user) return false;
    const blind = settings.rollSavesBlind?.some(key => key === "all" || key === "con");
    const rolls = await MidiQOL.socket().executeAsUser("rollAbility", user.id, {
        saveDetails: {actorUuid: victim.uuid, rollType: "save", rollAbilities: ["con"], rollDC: dc,
            isMagicSave: true, isFriendly: false, saveItemUuid: plan.spell.uuid},
        displayOptions: {chatMessage: true, fastForward: false, rollMode: blind ? "blindroll" : "gmroll"}
    });
    const roll = rolls?.[0];
    if (typeof roll?.isSuccess === "boolean") return !roll.isSuccess;
    return Number.isFinite(roll?.total) && roll.total < dc;
}

function duration(plan, special) {
    const seconds = plan.spell.system.duration.units === "minute" ? Number(plan.spell.system.duration.value || 1) * 60 : 60;
    const combat = game.combat;
    if (special) return combat?.started ? {} :
        {seconds: CONFIG.time.roundTime || 6, startTime: game.time.worldTime};
    return combat?.started
        ? {rounds: Math.ceil(seconds / (CONFIG.time.roundTime || 6)), startRound: combat.round,
            startTurn: combat.turn, combat: combat.id}
        : {seconds, startTime: game.time.worldTime};
}

function overtime(name, dc, ability, {formula, type} = {}) {
    const fields = [
        `turn=${formula ? "start" : "end"}`, "allowIncapacitated=true", "rollType=save",
        `saveAbility=${ability}`, `saveDC=${dc}`, "saveMagic=true", "saveRemove=true", `name=${name}`
    ];
    if (formula) fields.push("damageBeforeSave=true", "saveDamage=fulldamage", `damageRoll=${formula}`, `damageType=${type}`);
    else fields.push("saveDamage=nodamage");
    return change("flags.midi-qol.OverTime", fields.join(","));
}

async function effect(plan, {actor = plan.target.actor, statuses = [], changes = [],
    special, extra = {}, concentration = false} = {}) {
    if (statuses.some(status => immunity(actor, status))) return;
    const flags = {[smiteModule]: extra};
    if (special) flags.dae = {specialDuration: [special]};
    return chrisPremades.utils.effectUtils.createEffect(actor, {
        name: smiteRules[plan.key].name, img: plan.spell.img, origin: plan.spell.uuid,
        description: "", duration: duration(plan, special), statuses, changes, flags
    }, {animate: false, concentrationItem: concentration ? plan.spell : undefined});
}

async function repeatCondition(plan, status, ability) {
    const dc = saveDC(plan);
    if (!Number.isFinite(dc)) return;
    await effect(plan, {statuses: [status], changes: [overtime(smiteRules[plan.key].name, dc, ability)]});
}

async function reveal(plan) {
    const revealing = plan.key === "shiningSmite";
    const changes = [
        change("system.traits.ci.value", "invisible", 2),
        change(revealing ? "ATL.light.bright" : "ATL.light.dim", "5", 4)
    ];
    if (revealing) changes.push(change("flags.midi-qol.grants.advantage.attack.all", "1"));
    await effect(plan, {changes, concentration: true});
}

async function thunderPush(source, target) {
    if (!source || source.document.parent !== target.document.parent || canvas.scene !== target.document.parent) return;
    const dx = target.center.x - source.center.x;
    const dy = target.center.y - source.center.y;
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const pixelsPerFoot = canvas.dimensions.size / canvas.dimensions.distance;
    for (let distance = 10; distance > 0; distance -= 5) {
        const scale = distance * pixelsPerFoot / length;
        const x = target.document.x + dx * scale;
        const y = target.document.y + dy * scale;
        const point = canvas.grid.getSnappedPoint({x, y}, {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
        const center = {x: point.x + target.w / 2, y: point.y + target.h / 2};
        if (target.checkCollision(center, {origin: target.center, type: "move", mode: "any"})) continue;
        if (point.x === target.document.x && point.y === target.document.y) continue;
        const waypoint = {...point, elevation: target.document.elevation, action: "displace"};
        await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(target.document.parent, "Token", [{_id: target.id}], {
            movement: {[target.id]: {waypoints: [waypoint], autoRotate: false, showRuler: false}}
        });
        return;
    }
}

async function banish(workflow, plan) {
    const damage = workflow.damageList?.find(entry =>
        entry.tokenUuid === plan.target.document.uuid || entry.tokenId === plan.target.id);
    const hp = plan.separate ? plan.target.actor.system.attributes.hp.value
        : damage?.newHP ?? plan.target.actor.system.attributes.hp.value;
    if (hp > 50 || !await failedSave(plan)) return;
    const doc = plan.target.document;
    const applied = await effect(plan, {statuses: ["incapacitated"],
        changes: [change("flags.midi-qol.neverTarget", true, 5)], concentration: true,
        extra: {banished: {uuid: doc.uuid, hidden: doc.hidden}}
    });
    if (applied && !doc.hidden) await chrisPremades.utils.genericUtils.update(doc, {hidden: true}, {}, true);
}

async function restoreBanished(effect) {
    const data = effect.flags?.[smiteModule]?.banished;
    if (!data || data.hidden || !game.users.activeGM?.isSelf) return;
    const token = await fromUuid(data.uuid);
    if (!token?.hidden) return;
    if (token.actor?.effects.some(entry => entry.flags?.[smiteModule]?.banished?.uuid === data.uuid)) return;
    await token.update({hidden: false});
}

async function boneChill(workflow, plan) {
    const victim = plan.target.actor;
    const dc = saveDC(plan);
    if (!Number.isFinite(dc) || immunity(victim, "exhaustion") || !await failedBoneSave(plan, dc)) return;
    const total = victim.system.attributes.exhaustion;
    const maximum = CONFIG.DND5E.conditionTypes.exhaustion.levels;
    const template = plan.spell.effects.find(entry => entry.flags?.[cpr]?.info?.identifier === boneLedger);
    if (!template || !Number.isFinite(total) || total >= maximum) return;
    const data = template.toObject();
    const id = foundry.utils.randomID();
    const ledger = victim.flags[cpr]?.[boneLedger];
    data._id = id;
    data.origin = plan.spell.uuid;
    data.duration = duration(plan);
    data.flags[cpr].boneChillingSmite = {dc, targetUuid: plan.target.document.uuid};
    data.changes = [change("flags.dae.onUpdateTarget", [plan.spell.uuid, plan.target.document.uuid,
        workflow.token?.document.uuid ?? "", workflow.actor.uuid, boneLedger, "ItemMacro",
        "system.attributes.exhaustion", `smiteEffectId=${id}`].join(","))];
    const generic = chrisPremades.utils.genericUtils;
    const [applied] = await generic.createEmbeddedDocuments(victim, "ActiveEffect", [data], {keepId: true});
    if (!applied) return;
    try {
        await generic.update(victim, {"system.attributes.exhaustion": total + 1,
            [`flags.${cpr}.${boneLedger}`]: {id, levels: Math.min(total, ledger?.levels ?? 0) + 1}});
    } catch (error) {
        if (victim.flags[cpr]?.[boneLedger]?.id !== id) await generic.remove(applied);
        throw error;
    }
    if (ledger?.id) {
        const previous = victim.effects.get(ledger.id);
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
    for (const ref of [entry.flags?.dnd5e?.dependentOn, entry.flags?.[cpr]?.concentrationEffectUuid, entry.origin]) {
        if (!ref) continue;
        const document = await fromUuid(ref);
        if (document?.documentName === "ActiveEffect") {
            const source = document.origin ? await fromUuid(document.origin) : null;
            const item = source?.item ?? source;
            if (item?.type === "spell") return {item, parent: document};
        }
        const item = document?.item ?? document;
        if (item?.type === "spell") return {item, parent: null};
    }
}

async function supernal(workflow, plan) {
    const target = plan.target.actor;
    const scoped = new Map();
    for (const candidate of target.effects) {
        if (!candidate.active || candidate.transfer) continue;
        const origin = await spellOrigin(candidate);
        if (!origin) continue;
        const ownConcentration = candidate.statuses.has("concentrating");
        const level = chrisPremades.utils.effectUtils.getCastLevel(candidate) ??
            (origin.parent && chrisPremades.utils.effectUtils.getCastLevel(origin.parent)) ?? origin.item.system.level;
        const document = origin.parent?.parent === target ? origin.parent : candidate;
        const existing = scoped.get(document.id);
        if (!existing || ownConcentration) scoped.set(document.id, {document, level, ownConcentration, spell: origin.item.name});
    }
    const gm = game.users.activeGM;
    if (!gm || !scoped.size) return;
    const rows = [...scoped.values()];
    const choice = await ask({userId: gm.id, actorName: target.name, valid: () => !workflow.aborted, fallback: false}, {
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
    const ability = plan.activity?.spellcastingAbility ?? workflow.actor.system.attributes.spellcasting;
    for (const [id, entry] of scoped) {
        if (!choice[id] || !target.effects.has(id)) continue;
        const level = Number(choice[`level-${id}`] ?? entry.level);
        if (!entry.ownConcentration && (!Number.isInteger(level) || level < 0 || level > 9)) continue;
        if (!entry.ownConcentration && level > 3) {
            if (!ability) continue;
            const dc = 10 + level;
            const rolls = await workflow.actor.rollAbilityCheck({ability, target: dc}, {configure: true});
            if (!rolls?.[0] || rolls[0].isSuccess === false || rolls[0].total < dc) continue;
        }
        await chrisPremades.utils.genericUtils.remove(entry.document);
    }
}

export async function healFromSplattering(workflow, turn) {
    const actor = workflow.actor;
    const splatter = actor.effects?.find(entry => entry.active && entry.flags?.[smiteModule]?.splattering);
    const data = splatter?.flags[smiteModule].splattering;
    if (!data || turn && data.turn === turn) return;
    await splatter.update({[`flags.${smiteModule}.splattering.turn`]: turn});
    const roll = await new CONFIG.Dice.DamageRoll(data.formula, {}, {type: "healing"}).evaluate();
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token, actor}),
        flavor: "Splattering Smite — Healing"});
    if (workflow.token) await MidiQOL.applyTokenDamage([{type: "healing", value: roll.total, properties: new Set(["spell"])}],
        roll.total, new Set([workflow.token]), workflow.item, new Set(), {workflow});
}

export async function applySmiteRider(workflow, plan, ownTurn, turn) {
    const target = plan.target.actor;
    const {effectUtils} = chrisPremades.utils;
    void playImpact(plan.spell, plan.target);
    switch (plan.key) {
        case "searingSmite": {
            const dc = saveDC(plan);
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
