import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {canSpend, ownsActor, takeApprovedCast} from "../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {distanceInFeet} from "../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";
import {changeRisk, faces, held, reserve, risk} from "../classes/gunslinger/risk.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let spending = new Set();
let spellRequests = new Map([
    ["shieldMaidensFavor", "shieldMaidensFavorRequest"],
    ["shieldingWord", "shieldingWordRequest"],
    ["nobleSacrifice", "nobleSacrificeRequest"],
    ["orrosMarkOfFateCustom", "orrosRequest"]
]);
let reactionSources = new Map([
    ["magicReflection", "items"],
    ["deftDeflectionManeuver", "items"],
    ["riskGunslinger", "items"],
    ["dragonTouchedFocusStirring", "items"],
    ["guardianCoil", "items"],
    ["shieldMaster", "items"],
    ["defenderHoneyEffect", "effects"],
    ["persistentDrakeInfusedStrikes", "items"],
    ["persistentSteelDeflect", "items"],
    ["primalBodyBlock", "items"],
    ["primalHarry", "items"],
    ["ragefulNimbusRetribution", "items"]
]);

function identifier(document) {
    return document?.flags?.["chris-premades"]?.info?.identifier;
}

function available(actor) {
    return !chrisPremades.utils.actorUtils.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false, false);
}

export function reactionSlots(activity) {
    if (!activity) return [];
    if (!activity.requiresSpellSlot) return [{key: "innate", label: "Use the Spell"}];
    let {method, level: minimum = 1} = activity.item.system;
    let casting = CONFIG.DND5E.spellcasting;
    let choices = [];
    for (let [key, {level, type, value, max}] of Object.entries(activity.actor.system.spells ?? {})) {
        if (!type || !(max > 0 && value > 0) || !Number.isInteger(level) || level < minimum || level > 9) continue;
        if (method !== type && (casting[method]?.exclusive?.spells || casting[type]?.exclusive?.slots)) continue;
        let label = key === "pact" ? `Pact Slot (Level ${level})` : `Level ${level} Slot`;
        choices.push({key, label, level, type});
    }
    return choices;
}

export function reactionDistance(source, target) {
    if (source.document.parent !== target.document.parent) return NaN;
    if (source.document.uuid === target.document.uuid) return 0;
    let distance = chrisPremades.utils.tokenUtils.getDistance(source, target);
    return distanceInFeet(distance, source.document.parent);
}

export function shieldChoices(activity, distance) {
    let options = [];
    if (!Number.isFinite(distance) || distance < 0) return options;
    for (let {key: slotKey, level, type, label} of reactionSlots(activity)) {
        if (level === undefined) {
            if (distance <= 30) options.push({key: slotKey, slotKey, label, level: 2, rangeLevels: 0, range: 30, tempHP: 15});
            continue;
        }
        for (let rangeLevels = 0; rangeLevels <= level - 2; rangeLevels++) {
            let range = 30 + 30 * rangeLevels;
            if (distance > range) continue;
            let tempHP = 15 + 5 * (level - 2 - rangeLevels);
            let text = `Level ${level}${type === "pact" ? " Pact" : ""} | ${range} ft. | ${tempHP} temporary HP`;
            options.push({key: `${slotKey}:${rangeLevels}`, slotKey, level, rangeLevels, range, tempHP, label: text});
        }
    }
    return options.sort((a, b) => a.level - b.level || a.rangeLevels - b.rangeLevels || a.slotKey.localeCompare(b.slotKey));
}

export function favorChoices(activity, source, target) {
    let actor = activity?.actor;
    let item = activity?.item;
    if (!actor || source?.actor !== actor || !target?.actor || activity.id !== "3yOmlh7efHCxI98t" ||
        identifier(item) !== "shieldMaidensFavor" || source.document.parent !== target.document.parent ||
        item.flags.dnd5e?.cachedFor || item.system.method === "spell" && !item.system.prepared ||
        !activity.canUse || !available(actor) || !chrisPremades.utils.activityUtils.canUse(activity)) return [];
    if (actor.uuid !== target.actor.uuid) {
        let side = source.document.disposition;
        if (item.flags["chris-premades"].config?.allyRequests !== true || side !== target.document.disposition ||
            ![CONST.TOKEN_DISPOSITIONS.FRIENDLY, CONST.TOKEN_DISPOSITIONS.HOSTILE].includes(side)) return [];
    }
    let distance = reactionDistance(source, target);
    if (!(distance >= 0 && distance <= 30)) return [];
    let ability = item.abilityMod ?? actor.system.attributes.spellcasting;
    let mod = Number(actor.system.abilities?.[ability]?.mod ?? actor.system.attributes.spell?.mod ?? 0);
    return reactionSlots(activity).map(slot => {
        let formula = `${slot.level ?? item.system.level}d10 ${mod < 0 ? "-" : "+"} ${Math.abs(mod)}`;
        return {...slot, formula, label: `${slot.label} · ${formula}`};
    }).sort((a, b) => a.level - b.level);
}

function prepareCast(spec, {activityUuid, targetUuid, sourceUuid, request}, sender) {
    let activity = fromUuidSync(activityUuid);
    let actor = activity?.actor;
    if (actor?.documentName !== "Actor" || activity.item?.type !== "spell") return false;
    if (ownsActor(sender, actor)) return;
    let target = fromUuidSync(targetUuid)?.object;
    if (!ownsActor(game.user, actor) || !target?.actor ||
        spec.point || spec.spellBrowser || !available(actor)) return false;
    let escape = foundry.utils.escapeHTML;
    let spell = identifier(activity.item);
    let cast = {activityUuid, targetUuid, actorUuid: actor.uuid, targetActorUuid: target.actor.uuid};
    if (spell === "shieldMaidensFavor") {
        let source = fromUuidSync(sourceUuid)?.object;
        let choices = favorChoices(activity, source, target);
        if (!choices.length || (target.document.hidden || source.document.hidden) && !game.user.isGM) return false;
        spec.content += `<p>Spend ${escape(actor.name)}’s Reaction on Shield-Maiden’s Favor for ${escape(target.name)}.</p>`;
        spec.inputs = [["button", [...choices.map(({label, key}) => ({label, name: key})),
            {label: "Decline", name: "decline"}], {displayAsRows: true}]];
        spec.buttons = undefined;
        return response => {
            let slotKey = response?.buttons;
            if (choices.some(choice => choice.key === slotKey)) return {...cast, slotKey,
                shieldMaidensFavorRequest: {sourceUuid, privateRoll: request?.privateRoll === true}};
        };
    }
    if (spell === "shieldingWord" && activity.id === "healShieldWordII") {
        let source = fromUuidSync(sourceUuid)?.object;
        if (source?.actor?.uuid !== actor.uuid || source.document.parent !== target.document.parent) return false;
        let choices = shieldChoices(activity, reactionDistance(source, target));
        if (!choices.length) return false;
        let oldPool = target.actor.system.attributes.hp.temp ?? 0;
        spec.content += `<p>Spend ${escape(actor.name)}’s Reaction on Shielding Word for ${escape(target.name)}.</p>`;
        spec.inputs = [["selectOption", [{name: "shieldCast", label: "Cast with", options: {
            options: choices.map(({key, label}) => ({value: key, label}))
        }}]]];
        spec.buttons = "okCancel";
        return response => {
            let choice = choices.find(option => option.key === response?.shieldCast);
            if (response?.buttons !== true || !choice) return;
            let {key, slotKey, rangeLevels} = choice;
            return {...cast, slotKey, shieldingWordRequest: {sourceUuid, recipientUuid: targetUuid, key, slotKey, rangeLevels, oldPool}};
        };
    }
    if (spell !== "orrosMarkOfFateCustom" || activity.id !== "orrosFateCast001" || target.actor.uuid !== actor.uuid ||
        typeof request !== "string" || !/^[a-zA-Z0-9]{16}$/.test(request)) return false;
    let slots = reactionSlots(activity);
    if (!slots.length) return false;
    spec.content += `<p>Spend ${escape(actor.name)}’s Reaction on Orros Mark of Fate for ${escape(target.name)}.</p>`;
    spec.inputs = [["button", [...slots.map(({label, key}) => ({label, name: key})),
        {label: "Cancel", name: "cancel"}], {displayAsRows: true}]];
    spec.buttons = undefined;
    return response => {
        let slotKey = response?.buttons;
        if (slots.some(slot => slot.key === slotKey)) return {...cast, slotKey, orrosRequest: request};
    };
}

registerRequest("castApprovedReaction", (sender, {token, keepPool}) => {
    let cast = takeApprovedCast(sender, token);
    if (!cast) return false;
    let activity = fromUuidSync(cast.activityUuid);
    let target = fromUuidSync(cast.targetUuid)?.object;
    if (activity?.actor?.uuid !== cast.actorUuid || target?.actor?.uuid !== cast.targetActorUuid) return false;
    if (cast.shieldingWordRequest) {
        if ((target.actor.system.attributes.hp.temp ?? 0) !== cast.shieldingWordRequest.oldPool) return false;
        cast.shieldingWordRequest.keepPool = keepPool === true;
    }
    return useReaction(activity, target, cast.slotKey, cast);
});

export async function castReaction(activity, target, slotKey, options, proof) {
    if (proof) {
        let keepPool = options?.shieldingWordRequest?.keepPool;
        return requestUser(proof.userId, "castApprovedReaction", {token: proof.token, keepPool}, proof.clientId);
    }
    return useReaction(fromUuidSync(activity.uuid), fromUuidSync(target.document.uuid)?.object, slotKey, options);
}

async function useReaction(activity, target, slotKey, options) {
    if (!game.users.activeGM?.active) return false;
    let actor = activity?.actor;
    let key = spellRequests.get(identifier(activity?.item));
    if (!ownsActor(game.user, actor) || !target?.actor || !key || !options?.[key] || spending.has(actor.uuid) ||
        !available(actor) || !reactionSlots(activity).some(slot => slot.key === slotKey)) return false;
    spending.add(actor.uuid);
    let saved = Array.from(game.user.targets, token => token.id);
    try {
        let slot = slotKey !== "innate";
        if (key === "shieldMaidensFavorRequest") {
            let request = options[key];
            let source = fromUuidSync(request.sourceUuid)?.object;
            let choice = favorChoices(activity, source, target).find(entry => entry.key === slotKey);
            if (!choice) return false;
            let workflow = await MidiQOL.completeActivityUse(activity.uuid, {
                spell: slot ? {slot: slotKey} : undefined,
                scaling: slot ? choice.level - activity.item.system.level : false,
                consume: {spellSlot: slot, resources: true},
                midiOptions: {targetUuids: [target.document.uuid], ignoreUserTargets: true, configureDialog: false,
                    workflowOptions: {[key]: true, targetConfirmation: "never"}}
            }, {configure: false}, request.privateRoll ? {rollMode: "blindroll"} : {});
            return workflow && !workflow.aborted ? {formula: choice.formula} : false;
        }
        let result = await activity.use({
            spell: slot ? {slot: slotKey} : undefined,
            consume: {spellSlot: slot, resources: true},
            midiOptions: {
                targetsToUse: new Set([target]), configureDialog: false,
                workflowOptions: {[key]: options[key], forceCompletion: true, targetConfirmation: "never",
                    ...(key === "orrosRequest" ? {noProvokeReaction: true} : {})}
            }
        }, {configure: false});
        return Boolean(result && !result.aborted);
    } finally {
        spending.delete(actor.uuid);
        let targets = game.user.targets;
        if (!targets.size || (targets.size === 1 && targets.has(target))) game.user.updateTokenTargets(saved);
    }
}

async function claimReaction(sender, {actorUuid, feature, proof}) {
    let collection = reactionSources.get(feature);
    if (!collection || typeof actorUuid !== "string" || !actorUuid || spending.has(actorUuid)) return false;
    spending.add(actorUuid);
    try {
        let actor = await fromUuid(actorUuid);
        if (actor?.documentName !== "Actor" || !await canSpend(sender, actor, feature, undefined, proof) || !available(actor)) return false;
        let eligible = document => identifier(document) === feature &&
            (feature !== "shieldMaster" || chrisPremades.utils.actorUtils.getEquippedShield(actor)) &&
            (feature !== "dragonTouchedFocusStirring" ||
            document.system.equipped && document.system.attuned && document.system.quantity > 0 &&
            chrisPremades.utils.itemUtils.getConfig(document, "family") === "metallic");
        let source = actor[collection].find(eligible);
        if (!source) return false;
        let wyrd = game.modules.get(moduleId)?.api?.pawnOfTheWyrd;
        if (wyrd && (await wyrd.interrupt(actor, source.name) || !available(actor) || actor[collection].get(source.id) !== source)) return false;
        if (!eligible(source)) return false;
        if (feature === "deftDeflectionManeuver" || feature === "riskGunslinger") {
            let canPay = () => available(actor) && faces(actor) > 1 && (feature === "riskGunslinger" ||
                (held(actor) && risk(actor)?.system.uses.value > reserve(source)));
            if (!await changeRisk(actor, 1, canPay)) return false;
        }
        await chrisPremades.utils.actorUtils.setReactionUsed(actor);
        return true;
    } finally {
        spending.delete(actorUuid);
    }
}

export async function spendReaction(actor, feature, proof) {
    let gm = game.users.activeGM;
    let data = {actorUuid: actor.uuid, feature, proof};
    if (!gm?.active) return ["guardianCoil", "shieldMaster", "riskGunslinger", "deftDeflectionManeuver", "dragonTouchedFocusStirring"].includes(feature) &&
        ownsActor(game.user, actor) && claimReaction(game.user, data);
    return game.user.id === gm.id ? claimReaction(game.user, data) : requestUser(gm.id, "claimReaction", data);
}

registerRequest("claimReaction", (sender, data) => game.user.id === game.users.activeGM?.id && claimReaction(sender, data));

Hooks.once("ready", () => {
    let mod = game.modules.get(moduleId);
    mod.api = {...mod.api, reactionCasts: {reactionSlots, castReaction, spendReaction, reactionDistance, shieldChoices, prepareCast}};
});
