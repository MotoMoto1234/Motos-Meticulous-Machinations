import {registerRequest, requestUser} from "../../../lib/utilities/user-requests.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {canSpend, confirmGMAction, ownsActor} from "../../../lib/utilities/spend-permissions.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {bendAnimation} from "./wild-magic-data.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {animate, announce, choice, configuration, die, effectOf, escape, feature, mods, tokenOf} from "./wild-magic-utils.mjs?mmm=fcf2b8787cae4e4d8ac9";

let claims = new Map();
let rollSeen = new WeakSet();

export function sorceryPool(actor) {
    return actor.items.find(item => ["sorceryPoints", "sorcery-points"].includes(mods().genericUtils.getIdentifier(item)) ||
        item.system.identifier === "sorcery-points");
}

function allied(source, beneficiary) {
    let disposition = source?.document?.disposition;
    let {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    return !!beneficiary?.actor && (disposition === FRIENDLY || disposition === HOSTILE) &&
        disposition === beneficiary.document.disposition && source.document.parent === beneficiary.document.parent;
}

function availablePool(source, rolling, beneficiary, item, manual = false) {
    let actor = source.actor;
    if (!actor || actor.uuid === rolling?.actor?.uuid) return;
    if (!manual) {
        let scene = source.document?.parent;
        if (configuration(item).automaticBend === false || !scene || !allied(source, beneficiary) ||
            rolling?.document.parent !== scene || MidiQOL.hasUsedReaction(actor) ||
            ![source, rolling, beneficiary].every(token => scene.tokens.has(token.id)) ||
            !mods().tokenUtils.canSee(source, rolling)) return;
    }
    if (MidiQOL.checkIncapacitated(actor, false, false)) return;
    let pool = sorceryPool(actor);
    if (pool?.system.uses.value >= 1) return pool;
}

async function claim(sender, actorUuid, sourceUuid, rollingUuid, alreadyMarked, beneficiaryUuid, proof) {
    let previous = claims.get(actorUuid) ?? Promise.resolve();
    let current = previous.catch(() => {}).then(async () => {
        let actor = await fromUuid(actorUuid);
        let source = sourceUuid ? (await fromUuid(sourceUuid))?.object : {actor};
        let rolling = rollingUuid ? (await fromUuid(rollingUuid))?.object : undefined;
        let beneficiary = beneficiaryUuid ? (await fromUuid(beneficiaryUuid))?.object : undefined;
        if (!actor || source?.actor?.uuid !== actor.uuid) return false;
        let item = feature(actor, "bend");
        if (!item) return false;
        let authorized = alreadyMarked ? ownsActor(sender, actor) ||
            await confirmGMAction(sender, actor, "Spend one Sorcery Point for Bend Luck") :
            await canSpend(sender, actor, "bendLuck", item.id, proof);
        if (!authorized || feature(actor, "bend") !== item) return false;
        let pool = availablePool(source, rolling, beneficiary, item, alreadyMarked);
        if (!pool) return false;
        let spent = pool.system.uses.spent;
        await pool.update({"system.uses.spent": spent + 1});
        try {
            if (!alreadyMarked) await MidiQOL.setReactionUsed(actor);
        } catch (error) {
            if (pool.system.uses.spent === spent + 1) await pool.update({"system.uses.spent": spent});
            throw error;
        }
        return true;
    });
    claims.set(actorUuid,current);
    try {return await current;}
    finally {if (claims.get(actorUuid) === current) claims.delete(actorUuid);}
}

async function spend(source, rolling, marked = false, beneficiary, proof) {
    let args = [source.actor.uuid, source.document?.uuid, rolling?.document?.uuid, marked, beneficiary?.document.uuid, proof];
    let gm = game.users.activeGM;
    return gm && !gm.isSelf ? await requestUser(gm.id,"bendLuck",args) : await claim(game.user,...args);
}

function numericTarget(value) {
    if (typeof value !== "number" && !(typeof value === "string" && value.trim())) return;
    let number = Number(value);
    if (Number.isFinite(number)) return number;
}

function withinReach(total, dc, direction) {
    if (!Number.isFinite(total) || !Number.isFinite(dc)) return false;
    return direction === "add" ? total < dc && total + 4 >= dc : total >= dc && total - 4 < dc;
}

function attackThreshold(workflow, target, challenge, glancing) {
    let ac = target.actor?.system?.attributes?.ac;
    let descriptor = workflow.targetDescriptors?.find(entry => entry.uuid === target.actor?.uuid);
    if (!ac) return;
    let action = workflow.activity?.actionType;
    let flags = workflow.actor.flags?.["midi-qol"];
    let grants = target.actor.flags?.["midi-qol"]?.grants?.attack;
    if ([flags?.fail, flags?.success].some(flag => flag?.all || flag?.attack?.all || flag?.attack?.[action]) ||
        [grants?.fail, grants?.success].some(flag => flag?.all || flag?.[action])) return;
    let bonus = numericTarget(grants?.bonus?.[action] || grants?.bonus?.all || 0);
    if (!Number.isFinite(bonus)) return;
    let base = descriptor?.ac ?? ac.value;
    let thresholdAdjustment = challenge ? 1 : -bonus;
    let statusCover = target.actor.statuses?.has("coverTotal") ? Infinity : ac.cover ?? 0;
    let cover = Math.max(statusCover, MidiQOL.computeCoverBonus(workflow.token, target, workflow.activity));
    if (workflow.activity?.midiProperties?.ignoreFullCover) {
        if ((workflow.activity.item ?? workflow.item)?.type === "spell") cover = 0;
        else if (cover === Infinity) cover = CONFIG.DND5E.statusEffects.coverThreeQuarters.coverBonus;
    }
    if (!Number.isFinite(cover)) return;
    if (glancing) return ac.EC ? ac.EC + base - ac.value : undefined;
    let ignore = flags?.ignoreCover || (action === "rsak" && workflow.actor.flags?.dnd5e?.spellSniper) ||
        (action === "rwak" && (flags?.sharpShooter || workflow.actor.flags?.dnd5e?.sharpShooter));
    if ((cover || statusCover) && ignore && ignore !== true && ignore !== "true") return;
    let coverDelta = ignore ? -statusCover : Math.max(0, cover - statusCover);
    if (target.actor.type === "vehicle" && !(game.modules.get("wjmais")?.active && target.actor.flags?.wjmais?.crew?.min != null)) {
        return numericTarget(target.actor.flags?.["midi-qol"]?.inMotion ? ac.flat : ac.motionless) + thresholdAdjustment;
    }
    let flanking = descriptor?.flankingBonus ?? 0;
    if (flanking && (MidiQOL.configSettings().optionalRules?.flankingBonus ?? "advantage") === "advantage") flanking = 0;
    return base + coverDelta - flanking + thresholdAdjustment;
}

export async function bendRolledD20(roll, actor, token, rollMode, {
    valid = () => true, rollerId, attack, getSave
} = {}) {
    if (!roll?.validD20Roll || !Number.isFinite(roll.total) || rollSeen.has(roll) || !valid()) return;
    let roller = token ?? tokenOf(actor);
    let scene = roller?.document?.parent;
    if (!scene || !roller.actor) return;
    if (roll.d20?.options?.maximum === 1 || roll.d20?.options?.minimum === 99) return;
    rollSeen.add(roll);
    let requests = new Map();
    let extra = 0;
    function consider(beneficiary, direction, threshold, pending = valid) {
        let eligible = () => pending() && withinReach(roll.total + extra, threshold(), direction);
        let request = requests.get(beneficiary);
        if (request) request.conditions.push(eligible);
        else requests.set(beneficiary, {direction, conditions: [eligible]});
    }
    if (attack) {
        if (roll.isCritical || roll.isFumble || attack.isCritical || attack.isFumble || attack.useActiveDefence ||
            attack.tracker?.modifiers?.willFail || attack.tracker?.modifiers?.willSucceed) return;
        let challenge = ![undefined, false, "none"].includes(MidiQOL.checkRule("challengeModeArmor"));
        for (let target of attack.targets ?? []) {
            let pending = () => valid() && attack.targets.has(target);
            for (let glancing of challenge ? [false, true] : [false]) {
                let threshold = () => attackThreshold(attack, target, challenge, glancing);
                let dc = threshold();
                if (withinReach(roll.total, dc, "add")) consider(roller, "add", threshold, pending);
                else if (target !== roller && withinReach(roll.total, dc, "subtract")) consider(target, "subtract", threshold, pending);
            }
        }
    } else if (getSave) {
        let save = await getSave();
        if (!save || !valid() || !withinReach(roll.total + save.extra, save.dc, "add")) return;
        extra = save.extra;
        consider(roller, "add", () => save.dc);
    } else {
        let threshold = () => numericTarget(roll.options?.target);
        if (!withinReach(roll.total, threshold(), "add")) return;
        consider(roller, "add", threshold);
    }
    if (!requests.size) return;
    let sources = [];
    for (let document of scene.tokens) {
        let source = document.object;
        if (!source?.actor || source.actor.uuid === roller.actor.uuid) continue;
        let item = feature(source.actor, "bend");
        if (item && configuration(item).automaticBend !== false) sources.push({source, item});
    }
    if (!sources.length) return;
    for (let [beneficiary, {direction, conditions}] of requests) {
        let pending = () => conditions.some(condition => condition());
        if (await offerBend(roll, roller, beneficiary, sources, direction, rollMode, rollerId, pending)) return;
    }
}

async function offerBend(roll, roller, beneficiary, sources, direction, rollMode, rollerId, valid) {
    let blind = rollMode === "blindroll";
    let canSeeHidden = blind || game.users.get(mods().socketUtils.firstOwner(beneficiary.actor, true))?.isGM;
    let candidates = new Map();
    for (let candidate of sources) {
        let {source, item} = candidate;
        if (!candidates.has(source.actor.uuid) && (!source.document.hidden || canSeeHidden) &&
            availablePool(source, roller, beneficiary, item)) candidates.set(source.actor.uuid, candidate);
    }
    if (!candidates.size || !valid()) return;
    let action = direction === "add" ? "Add 1d4" : "Subtract 1d4";
    let detail = direction === "add" ? "A sorcerer can <strong>add 1d4</strong> to your roll." :
        "A sorcerer can <strong>subtract 1d4</strong> from the attack roll to help you avoid this hit.";
    let self = candidates.has(beneficiary.actor.uuid);
    let request = await choice(beneficiary.actor, "Ask for Bend Luck",
        `<p>${detail}</p><p>The chosen sorcerer decides whether to spend their Reaction and one Sorcery Point.</p>`,
        [...[...candidates].map(([uuid, {source}]) => [uuid === beneficiary.actor.uuid ? "Use my Bend Luck" : `Ask ${source.name}`,
            uuid, {image: source.document.texture?.src}]), ["Keep the Roll", "decline"]],
        {gm: blind, valid, rollMode, reaction: {feature: "bendLuck", stage: self ? "available" : "request",
            img: candidates.values().next().value.item.img}});
    let candidate = candidates.get(request);
    if (!candidate) return;
    let {source, item} = candidate;
    let available = () => valid() && (!source.document.hidden || canSeeHidden) &&
        feature(source.actor, "bend") === item && !!availablePool(source, roller, beneficiary, item);
    if (!available()) return;
    let authorization = {action: "bendLuck", actorUuid: source.actor.uuid, itemId: item.id};
    let subject = blind ? "The GM requests Bend Luck on a blind roll." :
        request === beneficiary.actor.uuid ? "An attack is about to hit you." : `<strong>${escape(beneficiary.name)}</strong> requests your help.`;
    let approval = blind ? "Roll 1d4" : action;
    let response = await choice(source.actor, "Bend Luck",
        `<p>${subject} Spend your Reaction and one Sorcery Point to <strong>${approval.toLowerCase()}</strong>?</p>`,
        [[approval, "approve"], ["Decline", "decline"]], {valid: available, spend: authorization, rollMode,
            reaction: {feature: "bendLuck", stage: "owner", img: item.img}});
    if (response !== "approve" || !available()) return;
    let rolled = await new Roll("1d4").evaluate();
    let {OperatorTerm,NumericTerm} = foundry.dice.terms;
    let operator = new OperatorTerm({operator: direction === "add" ? "+" : "-"});
    let bonus = await new NumericTerm({number:rolled.total,options:{flavor:"Bend Luck"}}).evaluate();
    if (!available() || !await spend(source, roller, false, beneficiary, authorization.proof)) return;
    roll.terms.push(operator,bonus);
    roll.resetFormula();
    roll._total += (direction === "add" ? 1 : -1) * rolled.total;
    let chat = {roll: rolled, rollMode};
    if (rollerId && rollerId !== game.user.id && rollMode === "selfroll") {
        chat.rollMode = "gmroll";
        chat.whisper = [rollerId];
    } else if (rollerId && rollMode === "gmroll") {
        chat.whisper = [...new Set([rollerId, ...ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id)])];
    }
    await announce(source.actor,`Bend Luck: ${direction === "add" ? "bonus" : "penalty"}`,chat)
        .catch(error=>console.warn("Machinations could not display the Bend Luck die",error));
    let viewers = blind ? ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id) : undefined;
    void animate(item,roller,{source,key:"bendAnimation",fallback:bendAnimation,viewers});
    return true;
}

export async function manualBend(actor, token) {
    let source = token ?? tokenOf(actor) ?? {actor};
    if (!await spend(source,undefined,true)) return;
    let result = await die(actor,"1d4","Bend Luck");
    await announce(actor,`<p>Apply <strong>${result.total}</strong> as a bonus or penalty to the triggering d20 test.</p>`);
}

export function hasTidesReady(actor) {
    return !!effectOf(actor,"tides");
}

export async function clearTides(actor) {
    let effect = effectOf(actor,"tides");
    if (effect) await mods().genericUtils.remove(effect);
}

registerRequest("bendLuck", (sender, args) => game.user.id === game.users.activeGM?.id && claim(sender, ...args));
