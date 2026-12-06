import {hasRegisteredItemMacros} from "./register-item-macros.mjs";

let itemUseMedkits = new Set(["healingGas", "medalOfTheHorizonback", "punchCard"]);

function preserveMedkitState(item, changes, options) {
    let current = item.flags?.["chris-premades"]?.info;
    let next = changes.flags?.["chris-premades"]?.info;
    if (
        !item.actor ||
        options?.diff !== false ||
        options.recursive !== false ||
        !next?.identifier ||
        current?.identifier !== next.identifier ||
        !changes.system
    )
        return;
    let named = [changes, ...(changes.effects ?? [])].some(hasRegisteredItemMacros);
    let ammunition = item.system.type?.value === "ammo";
    if (!named && !ammunition && !itemUseMedkits.has(next.identifier)) return;
    if (item.system.quantity != null) changes.system.quantity = item.system.quantity;
    if (changes.system.uses && item.system.uses) changes.system.uses.spent = item.system.uses.spent;
    for (let [id, activity] of Object.entries(changes.system.activities ?? {})) {
        let previous = item.system.activities?.get?.(id) ?? item.system.activities?.[id];
        if (activity.uses && previous?.uses?.spent != null) activity.uses.spent = previous.uses.spent;
    }
    let key = "motos-meticulous-machinations";
    let state = item.flags?.[key] ?? {};
    if (next.identifier === "punchCard" && Object.hasOwn(state, "punches"))
        (changes.flags[key] ??= {}).punches = state.punches;
    if (!named) return;
    for (let field of ["boundActor", "boundUncommon", "counted", "crystals", "daydreamAt", "inkLost", "inscribed",
        "inscription", "measured", "namedTitan", "opened", "placedSummon", "placements", "rechargeAt", "sealedSpirit",
        "stoneRecipient", "stormSpent", "summonExpires", "unwoundEffect", "usedProfiles", "wearerEffect", "woundUntil"]) {
        if (Object.hasOwn(state, field)) (changes.flags[key] ??= {})[field] = state[field];
    }
    if ((state.counted || state.boundUncommon) && changes.system.uses) changes.system.uses.max = item.system.uses.max;
    if (!changes.system.activities) return;
    let bound = state.inscription || state.inscribed || state.boundActor;
    if (bound) changes.system.activities = item.toObject().system.activities;
    if (state.inscription && next.identifier === "spellScrollLevel9SpellName")
        (changes.flags["chris-premades"].activityIdentifiers ??= {}).mmmCopyInscribedSpell = "CopyBoundScroll9";
    if (state.boundUncommon || state.namedTitan) {
        for (let activity of item.system.activities ?? []) {
            let target = changes.system.activities[activity.id];
            if (target && activity.type === "summon") Object.assign(target, {profiles: activity.toObject().profiles, name: activity.name});
        }
    }
}

Hooks.on("preUpdateItem", preserveMedkitState);
