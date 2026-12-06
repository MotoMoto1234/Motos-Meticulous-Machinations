import {registerRequest, requestUser} from "./user-requests.mjs";
import {confirmGMAction, ownsActor} from "./spend-permissions.mjs";
import {bendAnimation} from "./wild-magic-data.mjs";
import {animate, announce, choice, configuration, die, effectOf, escape, feature, mods, tokenOf} from "./wild-magic-utils.mjs";

const claims = new Map();

const rollSeen = new WeakSet();

export function sorceryPool(actor) {
    return actor.items.find(item => ["sorceryPoints", "sorcery-points"].includes(mods().genericUtils.getIdentifier(item)) ||
        item.system.identifier === "sorcery-points");
}

function canBend(source, rolling, {automatic = true, alreadyMarked = false} = {}) {
    const item = feature(source?.actor, "bend");
    return !!item && (!automatic || configuration(item).automaticBend !== false) &&
        source.actor.uuid !== rolling?.actor?.uuid &&
        !(!alreadyMarked && MidiQOL.hasUsedReaction(source.actor)) &&
        !MidiQOL.checkIncapacitated(source.actor, false, false) &&
        sorceryPool(source.actor)?.system.uses.value >= 1 &&
        (!rolling || source.document.parent === rolling.document.parent && mods().tokenUtils.canSee(source, rolling));
}

async function claim(sender, actorUuid, sourceUuid, rollingUuid, alreadyMarked) {
    const previous = claims.get(actorUuid) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(async () => {
        const actor = await fromUuid(actorUuid);
        const source = sourceUuid ? (await fromUuid(sourceUuid))?.object : {actor};
        const rolling = rollingUuid ? (await fromUuid(rollingUuid))?.object : undefined;
        if (!actor || source?.actor?.uuid !== actor.uuid ||
            (!ownsActor(sender, actor) && !await confirmGMAction(sender, actor, "Spend one Sorcery Point for Bend Luck")) || (rollingUuid && !rolling) ||
            !canBend(source, rolling, {automatic: !alreadyMarked, alreadyMarked})) return false;
        const pool = sorceryPool(actor);
        const spent = pool.system.uses.spent;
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

async function spend(source, rolling, marked = false) {
    const args = [source.actor.uuid, source.document?.uuid, rolling?.document?.uuid, marked];
    const gm = game.users.activeGM;
    return gm && !gm.isSelf ? await requestUser(gm.id,"bendLuck",args) : await claim(game.user,...args);
}

export async function bendRolledD20(roll, actor, token, rollMode, valid = () => true, rollerId) {
    if (!roll?.validD20Roll || !Number.isFinite(roll.total) || rollSeen.has(roll) || !valid()) return;
    const roller = token ?? tokenOf(actor);
    const scene = roller?.document?.parent;
    if (!scene) return;
    rollSeen.add(roll);
    let blind = rollMode === "blindroll";
    let privateRoll = blind || rollMode === "selfroll" || rollMode === "gmroll" && game.user.isGM;
    let userId = rollerId ?? (privateRoll ? game.user.id : undefined);
    let canSeeHidden = rollerId ? blind || !!game.users.get(rollerId)?.isGM : privateRoll;
    const candidates = new Map();
    for (const document of scene.tokens) {
        const source = document.object;
        if (source?.actor && !candidates.has(source.actor.uuid) && canBend(source, roller) &&
            (!document.hidden || canSeeHidden)) candidates.set(source.actor.uuid, source);
    }
    if (!candidates.size) return;
    const request = await choice(actor, "Ask for Bend Luck",
        `The d20 test totaled <strong>${roll.total}</strong>. Choose a sorcerer to request their Reaction. They decide whether to add or subtract 1d4.`,
        [...[...candidates].map(([uuid,source]) => [`Ask ${escape(source.name)}`,uuid]),["Keep the Roll","decline"]],
        {gm: blind, userId, valid});
    const source = candidates.get(request);
    if (!source) return;
    const available = () => valid() && canBend(source,roller);
    if (!available()) return;
    const response = await choice(source.actor, "Bend Luck",
        `<strong>${escape(roller.name)}</strong> requests your Reaction. Spend one Sorcery Point to adjust the test by 1d4?`,
        [["Add 1d4","add"],["Subtract 1d4","subtract"],["Decline","decline"]], {valid:available});
    if (!["add","subtract"].includes(response) || !available()) return;
    const rolled = await new Roll("1d4").evaluate();
    const {OperatorTerm,NumericTerm} = foundry.dice.terms;
    const operator = new OperatorTerm({operator:response === "add" ? "+" : "-"});
    const bonus = await new NumericTerm({number:rolled.total,options:{flavor:"Bend Luck"}}).evaluate();
    if (!available() || !await spend(source,roller)) return;
    roll.terms.push(operator,bonus);
    roll.resetFormula();
    roll._total += (response === "add" ? 1 : -1) * rolled.total;
    let chat = {roll: rolled, rollMode};
    if (rollerId && rollerId !== game.user.id && rollMode === "selfroll") {
        chat.rollMode = "gmroll";
        chat.whisper = [rollerId];
    } else if (rollerId && rollMode === "gmroll") {
        chat.whisper = [...new Set([rollerId, ...ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id)])];
    }
    await announce(source.actor,`Bend Luck: ${response === "add" ? "bonus" : "penalty"}`,chat)
        .catch(error=>console.warn("Machinations could not display the Bend Luck die",error));
    void animate(feature(source.actor,"bend"),roller,{source,key:"bendAnimation",fallback:bendAnimation});
}

export async function manualBend(actor, token) {
    const source = token ?? tokenOf(actor) ?? {actor};
    if (!await spend(source,undefined,true)) return;
    const result = await die(actor,"1d4","Bend Luck");
    await announce(actor,`<p>Apply <strong>${result.total}</strong> as a bonus or penalty to the triggering d20 test.</p>`);
}

export function hasTidesReady(actor) {
    return !!effectOf(actor,"tides");
}

export async function clearTides(actor) {
    const effect = effectOf(actor,"tides");
    if (effect) await mods().genericUtils.remove(effect);
}

registerRequest("bendLuck", (sender, args) => game.user.id === game.users.activeGM?.id && claim(sender, ...args));
