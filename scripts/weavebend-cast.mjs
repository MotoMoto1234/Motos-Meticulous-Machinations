import {registerRequest, requestUser} from "./user-requests.mjs";
import {confirmGMAction} from "./spend-permissions.mjs";

const moduleId = "motos-meticulous-machinations";
const casting = new Set();
let pendingCasts = new Map();

function claimPendingCast(id) {
    let pending = pendingCasts.get(id);
    if (!pending || pending.claimed) return false;
    pending.claimed = true;
    return pending.valid();
}

async function castOnGM(sender, {spellUuid, reactorUuid, slotKey, request}) {
    if (game.user.id !== game.users.activeGM?.id || !game.user.isGM || !request?.id || typeof slotKey !== "string") return false;
    const [spell, reactor, source] = await Promise.all([
        fromUuid(spellUuid), fromUuid(reactorUuid), fromUuid(request.sourceTokenUuid)
    ]);
    const actor = reactor?.actor;
    const activity = spell?.system?.activities?.get("weavebendCast001");
    const {actorUtils, genericUtils, itemUtils, tokenUtils} = chrisPremades.utils;
    const {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    if (!activity || !actor || genericUtils.getIdentifier(spell) !== "weavebendCustom" || actor.uuid !== spell.actor?.uuid
        || casting.has(actor.uuid)) return false;
    let available = () => {
        let enemies = (reactor.disposition === FRIENDLY && source?.disposition === HOSTILE)
            || (reactor.disposition === HOSTILE && source?.disposition === FRIENDLY);
        if (!enemies || !reactor.object || !source?.object || reactor.parent.id !== source.parent.id ||
            actorUtils.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false) || !itemUtils.canUse(spell)) return false;
        let distance = tokenUtils.getDistance(reactor.object, source.object);
        if (!(distance >= 0 && distance <= 60) || !tokenUtils.canSee(reactor.object, source.object)) return false;
        if (!activity.requiresSpellSlot) return slotKey === "innate";
        let slot = actor.system.spells?.[slotKey];
        let level = slotKey === "pact" ? Number(slot?.level) : Number(slotKey.match(/^spell([1-9])$/)?.[1]);
        return slot?.value > 0 && level >= spell.system.level;
    };
    if (!available()) return false;
    casting.add(actor.uuid);
    let saved;
    try {
        let hostId = sender.id;
        if (!game.users.get(hostId)?.active || !await confirmGMAction(sender, actor, "Run the Weavebend activity as GM and spend its slot and Reaction")) return false;
        let approved = hostId === game.user.id ? claimPendingCast(request.id)
            : await requestUser(hostId, "claimWeavebend", request.id);
        if (!approved || game.user.id !== game.users.activeGM?.id || !available()) return false;
        saved = Array.from(game.user.targets, token => token.id);
        const result = await activity.use({
            spell: slotKey === "innate" ? undefined : {slot: slotKey},
            consume: {spellSlot: slotKey !== "innate", resources: true},
            midiOptions: {
                targetsToUse: new Set([reactor.object]),
                workflowOptions: {
                    forceCompletion: true, noProvokeReaction: true, weavebendRequest: {...request, managed: true}
                }
            }
        }, {configure: false});
        return Boolean(result);
    } finally {
        casting.delete(actor.uuid);
        const targets = game.user.targets;
        if (saved && (!targets.size || (targets.size === 1 && targets.has(reactor.object)))) game.user.updateTokenTargets(saved);
    }
}

async function castManagedWeavebend(payload, valid = () => true) {
    const gm = game.users.activeGM;
    let id = payload.request?.id;
    if (!id || !gm?.active || !valid() || pendingCasts.has(id)) return false;
    pendingCasts.set(id, {valid, claimed: false});

    try {
        if (game.user.id === gm.id) return await castOnGM(game.user, payload);
        return await requestUser(gm.id, "castWeavebend", payload);
    } finally {
        pendingCasts.delete(id);
    }
}

registerRequest("castWeavebend", castOnGM);
registerRequest("claimWeavebend", (sender, id) => sender.id === game.users.activeGM?.id && claimPendingCast(id));
Hooks.once("ready", () => {
    const mod = game.modules.get(moduleId);
    mod.api = {...mod.api, castManagedWeavebend};
});
