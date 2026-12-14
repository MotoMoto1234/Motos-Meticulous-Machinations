export let elements = ["acid", "cold", "fire", "lightning", "poison", "thunder"];
let tag = /\[(acid|cold|fire|lightning|poison|thunder)\]/gi;

function mappedFormula(formula, {from, to}) {
    return formula?.replace(tag, (match, type) => type.toLowerCase() === from ? "[" + to + "]" : match);
}

function isChromaticOrb(item) {
    return item.system.identifier === "chromatic-orb" || item.flags["chris-premades"]?.info?.identifier === "chromaticOrb";
}

function overtimeDamage(value, visit) {
    let separator = value.includes("#") ? "#" : ",";
    return value.split(separator).map(field => field.replace(/^(\s*damage(Type|Roll)\s*=\s*)(.*?)(\s*)$/i,
        (_match, prefix, key, content, space) => prefix + visit(key.toLowerCase(), content) + space)).join(separator);
}

export function castingElements(activity) {
    if (isChromaticOrb(activity.item)) return [];
    let item = activity.item, candidates = new Set([activity]), types = new Set();
    let activities = item.system.activities;
    let {itemUtils, activityUtils} = chrisPremades.utils;
    let repeatIds = itemUtils.getSpellActivities(item) ?? [];
    let followups = Array.from(activities.values()).filter(other => other.midiProperties?.automationOnly ||
        other.isOverTimeFlag || repeatIds.includes(activityUtils.getIdentifier(other)));
    if (activities.size - followups.length === 1) for (let other of followups) candidates.add(other);
    function addFormula(formula) {
        for (let match of (formula ?? "").matchAll(tag)) types.add(match[1].toLowerCase());
    }
    function addLinked(reference) {
        if (!reference || reference === "none") return;
        let linked = activities.get(reference) ?? Array.from(activities.values()).find(a => a.identifier === reference || a.uuid === reference);
        if (linked) candidates.add(linked);
    }
    for (let candidate of candidates) {
        if (candidate.otherActivity?.item === item) candidates.add(candidate.otherActivity);
        addLinked(candidate.midiProperties?.triggeredActivityId);
        for (let part of candidate.damage?.parts ?? []) {
            for (let type of part.types) types.add(type);
            addFormula(part.formula);
            if (part.scaling?.mode) addFormula(part.scaling.formula);
        }
        for (let link of candidate.effects ?? []) {
            for (let change of link.effect?.changes ?? []) {
                if (change.key.startsWith("flags.midi-qol.ActivityOverTime")) addLinked(change.value);
                if (change.key.startsWith("flags.midi-qol.OverTime")) overtimeDamage(String(change.value), (key, value) => {
                    if (key === "type") types.add(value.toLowerCase());
                    else addFormula(value);
                    return value;
                });
            }
        }
    }
    return elements.filter(type => types.has(type));
}

export function transmutedDamageUpdates(item, change) {
    if (!change || change.spellUuid !== item.uuid || !elements.includes(change.from) || !elements.includes(change.to) ||
        change.from === change.to || isChromaticOrb(item)) return {};
    let updates = {"flags.motos-meticulous-machinations.transmutedSpell": change};
    for (let [id, activity] of Object.entries(item._source.system.activities)) {
        let original = activity.damage?.parts;
        if (!original?.length) continue;
        let parts = original.map(part => {
            let mapped = part;
            if (part.types?.includes(change.from)) mapped = {...part, types: [change.to]};
            for (let [key, text] of [["bonus", part.bonus], ["custom", part.custom?.formula], ["scaling", part.scaling?.formula]]) {
                let formula = mappedFormula(text, change);
                if (formula !== text) mapped = {...mapped, [key]: key === "bonus" ? formula : {...part[key], formula}};
            }
            return mapped;
        });
        if (parts.some((part, i) => part !== original[i])) updates["system.activities." + id + ".damage.parts"] = parts;
    }
    return updates;
}

export function transmuteOvertime(value, change) {
    return overtimeDamage(value, (key, content) => key === "roll" ? mappedFormula(content, change) :
        content.toLowerCase() === change.from ? change.to : content);
}
