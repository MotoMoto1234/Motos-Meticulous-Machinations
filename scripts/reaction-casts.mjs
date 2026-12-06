let moduleId = "motos-meticulous-machinations";
let spending = new Set();
let eligibleCasts = {shieldingWord: "shieldingWordRequest", nobleSacrifice: "nobleSacrificeRequest",
    orrosMarkOfFateCustom: "orrosRequest"};
let socket;

export function reactionSlots(activity) {
    if (!activity) return [];
    if (!activity.requiresSpellSlot) return [{key: "innate", label: "Use the Spell"}];
    let method = activity.item.system.method;
    let spellcasting = CONFIG.DND5E.spellcasting;
    return Object.entries(activity.actor.system.spells ?? {}).flatMap(([key, slot]) => {
        let level = Number(slot.level ?? (key === "pact" ? undefined : key.match(/^spell([1-9])$/)?.[1]));
        let type = slot.type ?? (key === "pact" ? "pact" : "spell");
        if (method !== type && (spellcasting[method]?.exclusive?.spells || spellcasting[type]?.exclusive?.slots)) return [];
        if (!(slot.value > 0 && level >= activity.item.system.level && level <= 9)) return [];
        return [{key, label: key === "pact" ? `Pact Slot (Level ${level})` : `Level ${level} Slot`}];
    });
}

export function castReaction(activity, target, slotKey, options) {
    let gm = game.users.activeGM;
    if (!gm?.active) return;
    let request = {activityUuid: activity.uuid, targetUuid: target.document.uuid, slotKey, options};
    return game.user.id === gm.id ? castOnGM(request) : socket?.executeAsUser("castMachinationsReactionActivity", gm.id, request);
}

async function castOnGM({activityUuid, targetUuid, slotKey, options}) {
    if (game.user.id !== game.users.activeGM?.id) return false;
    let activity = fromUuidSync(activityUuid);
    let target = fromUuidSync(targetUuid)?.object;
    let actor = activity?.actor;
    let key = eligibleCasts[activity?.item?.flags?.["chris-premades"]?.info?.identifier];
    if (!actor || !target?.actor || !key || !options?.[key] || spending.has(actor.uuid) ||
        chrisPremades.utils.actorUtils.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false) ||
        !reactionSlots(activity).some(slot => slot.key === slotKey)) return false;
    spending.add(actor.uuid);
    let saved = Array.from(game.user.targets, token => token.id);
    try {
        let result = await activity.use({
            spell: slotKey === "innate" ? undefined : {slot: slotKey},
            consume: {spellSlot: slotKey !== "innate", resources: true},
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

async function claimReaction(actorUuid, feature) {
    if (game.user.id !== game.users.activeGM?.id || spending.has(actorUuid)) return false;
    spending.add(actorUuid);
    try {
        let actor = await fromUuid(actorUuid);
        if (!actor?.isOwner || chrisPremades.utils.actorUtils.hasUsedReaction(actor) ||
            MidiQOL.checkIncapacitated(actor, false, false)) return false;
        let sources = feature === "defenderHoneyEffect" ? actor.effects : actor.items;
        if (!["defenderHoneyEffect", "persistentDrakeInfusedStrikes", "persistentSteelDeflect", "ragefulNimbusRetribution"].includes(feature) ||
            !sources.some(document => document.flags["chris-premades"]?.info?.identifier === feature)) return false;
        await chrisPremades.utils.actorUtils.setReactionUsed(actor);
        return true;
    } finally {
        spending.delete(actorUuid);
    }
}

async function spendReaction(actor, feature) {
    let gm = game.users.activeGM;
    if (!gm?.active) return false;
    return game.user.id === gm.id ? claimReaction(actor.uuid, feature)
        : socket?.executeAsUser("claimMachinationsReaction", gm.id, actor.uuid, feature);
}

Hooks.once("socketlib.ready", () => {
    socket = globalThis.socketlib?.registerModule(moduleId);
    socket?.register("claimMachinationsReaction", claimReaction);
    socket?.register("castMachinationsReactionActivity", castOnGM);
});

Hooks.once("ready", () => {
    let mod = game.modules.get(moduleId);
    mod.api = {...mod.api, reactionCasts: {reactionSlots, castReaction, spendReaction}};
});
