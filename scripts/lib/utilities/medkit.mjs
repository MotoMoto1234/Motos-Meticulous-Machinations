let itemRules = new Map();
let familyRules = new Map();
let scope = "motos-meticulous-machinations";

export function inscriptionIdentifier(item) {
    let state = item?.flags?.[scope];
    if (!state?.inscribed && !state?.inscription) return;
    let id = item.flags["chris-premades"]?.info?.identifier;
    if (id?.startsWith("spellScroll") || id?.startsWith("spellwroughtTattoo")) return id;
}

export function restoreInscriptionName(item, changes) {
    let name = item.name;
    if (!name) return;
    changes.name = name;
    let activities = item.system.activities;
    let cast = activities.get("CastCommonSpell1") ?? activities.get("CastRareSpell001") ?? activities.get("ReadBoundScroll9");
    if (!cast) return;
    let spell = cast.name?.startsWith("Cast ") ? cast.name.slice(5) :
        item.flags["chris-premades"]?.castActivities?.find(link => link.activityId === cast.id)?.name ?? cast.cachedSpell?.name;
    if (spell && !name.endsWith(" · " + spell)) changes.name = name + " · " + spell;
}

export function registerMedkitRule(identifier, fields, restore) {
    itemRules.set(identifier, {fields, restore});
}

export function registerMedkitFamily(flag, restore) {
    familyRules.set(flag, restore);
}

export function keepMedkitFlags(state, changes, fields) {
    for (let field of fields) {
        if (Object.hasOwn(state, field)) (changes.flags[scope] ??= {})[field] = state[field];
    }
}

export function restoreMedkitState(item, changes, identifier) {
    let incoming = changes.flags["chris-premades"];
    if (incoming?.customConfig?.some(field => field.value === "applyCurse")) {
        let previous = item.flags["chris-premades"]?.config;
        (incoming.config ??= {}).applyCurse = previous?.applyCurse ?? false;
    }
    let state = item.flags[scope] ?? {};
    for (let flag of Object.keys(changes.flags[scope] ?? {})) {
        familyRules.get(flag)?.(item, changes, state);
    }
    let rule = itemRules.get(identifier);
    if (rule) {
        keepMedkitFlags(state, changes, rule.fields);
        rule.restore?.(item, changes, state);
    }
}

export function keepBoundActivities(item, changes, chooser, castId, {extraIds = [], template} = {}) {
    let incoming = changes.system.activities;
    if (!incoming) return;
    let activities = item.system.activities;
    let cast = activities.get(castId)?.toObject();
    if (!cast) return;
    delete incoming[chooser];
    let target = incoming[castId] ??= template ? structuredClone(template) : cast;
    if (cast.spell && target.type === "cast") {
        target.name = cast.name;
        target.spell.uuid = cast.spell.uuid;
        target.spell.spellbook = true;
    }
    for (let id of extraIds) {
        let previous = activities.get(id);
        if (previous) incoming[id] ??= previous.toObject();
    }
    return target;
}

export function keepSummonProfiles(item, changes, {name = false, maximum = false} = {}) {
    for (let [id, target] of Object.entries(changes.system.activities ?? {})) {
        if (target.type !== "summon") continue;
        let activity = item.system.activities.get(id);
        if (activity?.type !== "summon") continue;
        if (activity.profiles?.length) target.profiles = activity.toObject().profiles;
        if (name) target.name = activity.name;
        if (maximum && target.uses) target.uses.max = activity.uses.max;
    }
}
