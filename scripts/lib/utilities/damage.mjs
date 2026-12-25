import {active, claim, kind, remove, state} from "./effect.mjs?mmm=4f20b322f76d35425579";
import {choose} from "./activity.mjs?mmm=4f20b322f76d35425579";
import {checkGrantedAction, endGrantedAction} from "./item.mjs?mmm=4f20b322f76d35425579";
import {warn} from "./activity.mjs?mmm=4f20b322f76d35425579";
import {distanceInFeet} from "./token.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "./user-requests.mjs?mmm=4f20b322f76d35425579";

export function hasAttackDamagePart(row, type, absorbsFire = false) {
    return [...(row.damageDetails?.defaultDamage ?? []), ...(row.damageDetails?.bonusDamage ?? [])].some(
        part => (!type || part.type === type) && part.value > 0 && CONFIG.DND5E.damageTypes[part.type] &&
            !(absorbsFire && part.type === "fire") && !["healing", "temphp", "vitality", "maximum", "midi-none"].includes(part.type) &&
            !part.active?.absorption && !part.active?.type?.absorption
    );
}

export function unarmed(w) {
    return (
        w.activity?.attack?.type?.classification === "unarmed" ||
        w.item.system.type?.baseItem === "unarmedstrike" ||
        ["unarmed-strike", "unarmedStrike", "monkUnarmedStrike", "pugilistUnarmedStrike"].includes(
            w.item.flags?.["chris-premades"]?.info?.identifier ?? w.item.system.identifier
        )
    );
}

export async function changeStrikeType(workflow, effect, base, damageType, choose) {
    if (!unarmed(workflow)) return;
    let choice = await choose(workflow.actor, effect.name, "Choose the damage for this strike.", [
        ["Normal", "normal"],
        [damageType, "change"]
    ]);
    if (choice !== "change") return;
    base.options.type = damageType;
    await workflow.setDamageRolls(workflow.damageRolls);
}

export async function checkBreath(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let target = workflow.targets.first();
    let {tokenUtils} = chrisPremades.utils;
    if (workflow.targets.size !== 1 || !target?.actor || !workflow.token || !tokenUtils.canSee(workflow.token, target))
        return warn("Choose one visible creature within 30 feet.");
    let distance = distanceInFeet(tokenUtils.getDistance(workflow.token, target), workflow.token.document.parent);
    if (!(distance >= 0 && distance <= 30)) return warn("The target is outside the breath's 30-foot range.");
}

export async function finishBreath(context) {
    let {workflow} = context;
    if (workflow.damageRolls?.length && workflow.saveDisplayData?.some(entry =>
        workflow.targets.has(entry.target) && Number.isFinite(Number.parseFloat(entry.rollTotal))))
        await endGrantedAction(context);
}

export async function checkDischarge(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    if (MidiQOL.hasUsedReaction(workflow.actor)) return warn("Your reaction has already been spent.");
    if (workflow.targets.size !== 1 || !workflow.targets.first()?.actor || workflow.targets.first().actor === workflow.actor)
        return warn("Choose the creature that touched or hit you.");
}

export async function finishDischarge(context) {
    if (context.workflow.damageRolls?.length) await endGrantedAction(context);
}

function sumDamage(parts, byType) {
    let total = 0;
    for (let part of parts) {
        if (["healing", "temphp", "vitality", "maximum", "midi-none"].includes(part.type)) continue;
        if (part.active?.absorption || part.active?.type?.absorption) continue;
        total += part.value;
        if (byType) byType.set(part.type, (byType.get(part.type) ?? 0) + part.value);
    }
    return total;
}

function matchesDamageTypes(byType, types) {
    if (!types) return true;
    let typed = 0;
    for (let [type, amount] of byType) {
        if (types.includes(type)) typed += amount;
    }
    return typed >= 1;
}

export function qualifiedDamageTotal(parts, types) {
    let byType = types && new Map();
    let total = sumDamage(parts, byType);
    return total >= 1 && matchesDamageTypes(byType, types) ? total : 0;
}

let pendingDamage = new WeakMap();

export function workflowDamageReaction(name, eligible, types, apply) {
    registerRequest(name, (sender, {sourceUuid, actorUuid, recipientUuid, hit}) => {
        if (!game.users.activeGM?.isSelf) return;
        let source = fromUuidSync(sourceUuid);
        let target = fromUuidSync(hit.targetUuid);
        let recipient = fromUuidSync(recipientUuid);
        if (source?.documentName !== "Actor" || !source.testUserPermission(sender, "OWNER") ||
            target?.documentName !== "Token" || target.actor?.uuid !== actorUuid || !recipient ||
            (recipient !== target.actor && recipient.parent !== target.actor && recipient.parent?.actor !== target.actor) ||
            !Number.isFinite(hit.amount) || hit.amount < 1 || !Array.isArray(hit.types)) return;
        if (eligible(recipient)) return apply(recipient, hit);
    });

    return function queue(workflow, row, recipient, qualifies) {
        if (workflow.aborted || !row?.wasHit || !eligible(recipient)) return;
        let pending = pendingDamage.get(workflow);
        if (!pending) {
            pending = new Map();
            pendingDamage.set(workflow, pending);
        }
        let key = name + ":" + row.targetUuid + ":" + recipient.uuid;
        let entry = pending.get(key);
        if (!entry) {
            let finish = hit => {
                let gm = game.users.activeGM;
                if (!gm) return;
                if (!gm.isSelf) return requestUser(gm.id, name, {
                    sourceUuid: workflow.actor.uuid, actorUuid: row.actorUuid, recipientUuid: recipient.uuid, hit
                });
                if (fromUuidSync(recipient.uuid) === recipient && eligible(recipient)) return apply(recipient, hit);
            };
            entry = {rows: new Map(), types, finish};
            pending.set(key, entry);
        }
        entry.rows.set(row.damageSelector, {row, qualifies});
    };
}

Hooks.on("midi-qol.RollComplete", async workflow => {
    let pending = pendingDamage.get(workflow);
    if (!pending) return;
    pendingDamage.delete(workflow);
    if (workflow.aborted) return;
    let totals = new Map();
    let tasks = [];
    for (let entry of pending.values()) {
        let hit;
        for (let {row, qualifies} of entry.rows.values()) {
            if (!row.wasHit || (qualifies && !qualifies(row))) continue;
            let result = totals.get(row);
            if (!result) {
                let byType = new Map();
                let amount = sumDamage(row.damageDetail, byType);
                result = {amount, byType};
                totals.set(row, result);
            }
            if (!(result.amount >= 1) || !matchesDamageTypes(result.byType, entry.types)) continue;
            hit ??= {targetUuid: row.targetUuid, amount: 0, oldTempHP: row.oldTempHP, types: []};
            hit.amount += result.amount;
            for (let [type, value] of result.byType) {
                if (value >= 1 && !hit.types.includes(type)) hit.types.push(type);
            }
        }
        if (hit) tasks.push(entry.finish(hit));
    }
    await Promise.all(tasks);
});

export function rollAudience(workflow) {
    let card = workflow.chatCard;
    let author = card?.author?.id ?? game.user.id;
    let modes = [workflow.damageRolls?.[0]?.options?.rollMode, workflow.rollOptions?.rollMode,
        workflow.activity?.midiProperties?.rollMode];
    let mode = ["blindroll", "selfroll", "gmroll", "publicroll"].find(value => modes.includes(value))
        ?? (card ? "publicroll" : game.settings.get("core", "rollMode"));
    let whisper = card?.whisper ?? [];
    if (card?.blind || mode === "blindroll") {
        let gms = game.users.filter(user => user.isGM && (!whisper.length || whisper.includes(user.id)));
        return {mode: "blindroll", viewers: gms.map(user => user.id)};
    }
    if (mode === "selfroll" || (whisper.length === 1 && whisper[0] === author)) {
        return {mode: "selfroll", viewers: [author]};
    }
    if (whisper.length || mode === "gmroll") {
        let recipients = whisper.length ? whisper : game.users.filter(user => user.isGM).map(user => user.id);
        return {mode: "gmroll", viewers: [...new Set([...recipients, author])]};
    }
    return {mode: "publicroll"};
}

export function reduceCalculatedDamage(actor, row, reduction, reason) {
    MidiQOL.modifyDamageBy({damageItem: row, value: -reduction, reason});
    row.totalDamage -= reduction;

    let net = 0, temp = 0;
    for (let part of row.damageDetail) {
        if (part.type === "temphp") temp += part.value;
        else if (!["vitality", "maximum", "midi-none"].includes(part.type)) net += part.value;
    }
    row.healingAdjustedTotalDamage = Math.trunc(net);
    let absorbed = Math.min(row.oldTempHP, Math.max(0, row.healingAdjustedTotalDamage));
    row.newTempHP = Math.floor(Math.max(row.oldTempHP - absorbed, temp));
    row.tempDamage = row.oldTempHP - row.newTempHP;
    row.hpDamage = Math.clamp(row.healingAdjustedTotalDamage - absorbed, -actor.system.attributes.hp.damage, row.oldHP);
    row.newHP = row.oldHP - row.hpDamage;
}

export function confirmed(w) {
    return new Set([...(w.hitTargets ?? []), ...(w.hitTargetsEC ?? [])]);
}

export async function strikeDamage(w, e, apply) {
    if (
        !active(e, w.actor) ||
        w.aborted ||
        !w.activity?.hasAttack ||
        !confirmed(w).size ||
        !w.damageRolls?.length ||
        !claim(w, e.uuid)
    )
        return;
    await apply(w, e, w.damageRolls[0], state(e));
}

export function applyStrikeType(workflow, effect, base, flags) {
    return changeStrikeType(workflow, effect, base, flags.commonEffect.strikeType, choose);
}

export let damagePart = (formula, type) => ({custom: {enabled: true, formula}, types: [type]});

export function applyRiderTemplate(actor, ammo, activity) {
    let template = activity.applicableEffects[0];
    if (!template) return;
    let data = template.toObject();
    delete data._id;
    data.origin = ammo.uuid;
    return chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
}

export async function riderSave(w, item, actor, abilityOrActivity, dc) {
    let activity = typeof abilityOrActivity === "string" ? undefined : abilityOrActivity;
    let abilities = activity ? [...activity.save.ability] : [abilityOrActivity];
    dc ??= activity.save.dc.value;
    let owner = chrisPremades.utils.socketUtils.firstOwner(actor);
    if (!owner?.active) return;
    let settings = MidiQOL.configSettings(),
        blind = settings.rollSavesBlind?.some((key) => key === "all" || abilities.includes(key));
    let [test] =
        (await MidiQOL.socket().executeAsUser("rollAbility", owner.id, {
            saveDetails: {
                actorUuid: actor.uuid,
                rollType: "save",
                rollAbilities: abilities,
                rollDC: dc,
                isMagicSave: true,
                saveItemUuid: item.uuid,
                saveActivityUuid: activity?.uuid,
                itemCardUuid: w.itemCardUuid
            },
            displayOptions: {
                chatMessage: true,
                fastForward: owner.isGM,
                rollMode: blind ? "blindroll" : settings.autoCheckSaves === "allShow" ? "publicroll" : "gmroll"
            }
        })) ?? [];
    return test?.total;
}

export function fireAmount(parts) {
    return parts.filter((p) => p.type === "fire" && p.value > 0).reduce((sum, p) => sum + p.value, 0);
}

function wardOn(actor) {
    return actor?.effects.find(effect => !effect.disabled && !effect.isSuppressed && state(effect).stone === "juniper");
}

function wardPoints(effect) {
    return state(effect).ward ?? 0;
}

let protectionAtHit = new WeakMap();

export function recordProtection(row, target) {
    if (!row || !target || protectionAtHit.has(row)) return;
    let ward = wardPoints(wardOn(target));
    let shield = kind(target, "fireShield");
    if (ward || shield) protectionAtHit.set(row, {ward: ward ?? 0, shield: !!shield});
}

export function remainingDamage(row) {
    if (!(row?.totalDamage > 0) || !(row.healingAdjustedTotalDamage > 0)) return 0;
    let protection = protectionAtHit.get(row);
    let fire = protection?.shield ? fireAmount(row.damageDetail ?? []) : 0;
    return Math.max(0, row.healingAdjustedTotalDamage - fire - Math.floor(fire / 2) - (protection?.ward ?? 0));
}

export function realDamage(row, type) {
    if (!row?.wasHit || !remainingDamage(row)) return false;
    return hasAttackDamagePart(row, type, protectionAtHit.get(row)?.shield);
}

let usedShields = new WeakSet();
let trackedDamage = new WeakMap();

export async function applyTrackedDamage(actor, parts) {
    let options = {};
    trackedDamage.set(options, 0);
    await actor.applyDamage(parts, options);
    return trackedDamage.get(options);
}

function afterShield(shield, amount, absorption) {
    if (!shield || usedShields.has(shield)) return amount;
    return amount - absorption.amount - Math.floor(absorption.amount / 2);
}

export function afterOtherWards(actor, amount, options) {
    let fire = options?.mmmFireAbsorption;
    let shield = fire && actor.effects.get(fire.id);
    return Math.max(0, afterShield(shield, amount, fire) - wardPoints(wardOn(actor)));
}

export function coordinateAbsorption(spendWard) {
    Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
        let hp = actor.system.attributes.hp,
            absorption = options?.mmmFireAbsorption;
        let shield = absorption && actor.effects.get(absorption.id);
        let stone = wardOn(actor);
        let left = afterShield(shield, amount, absorption);
        let blocked = Math.min(Math.max(0, left), wardPoints(stone));
        if (!blocked && left === amount) return;
        left -= blocked;
        let tempLost = Math.max(0, Math.min(hp.temp, left));
        updates["system.attributes.hp.temp"] = Math.max(
            (hp.temp ?? 0) - tempLost,
            updates["system.attributes.hp.temp"] ?? 0
        );
        updates["system.attributes.hp.value"] = Math.min(
            hp.value + hp.damage,
            Math.max(0, hp.value - left + tempLost)
        );
        options.mmmAbsorption = {shield: shield?.id, ward: blocked ? stone.id : null, blocked};
    });

    Hooks.on("dnd5e.applyDamage", async (actor, amount, options) => {
        let p = options?.mmmAbsorption;
        if (trackedDamage.has(options))
            trackedDamage.set(options, Math.max(0, amount - (p?.blocked ?? 0) - (options.mmmBangleAbsorbed ?? 0)));
        if (!p) return;
        delete options.mmmAbsorption;
        let shield = actor.effects.get(p.shield),
            ward = actor.effects.get(p.ward);
        if (shield && !usedShields.has(shield)) {
            usedShields.add(shield);
            await remove(shield);
        }
        if (ward) await spendWard(ward, p.blocked);
    });
}
