import {transmutedDamageUpdates, transmuteOvertime} from "./transmuted-damage.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";

export function effectMark(effect) {
    return effect?.flags?.["midi-qol"]?.castData?.mmmHeightenedSpell ?? effect?.flags?.[moduleId]?.heightenedSpell;
}

// Midi rebuilds the activity from its UUID at each tick. Resolve it through the affected effect to recover this cast.
Hooks.once("init", () => {
    libWrapper.register(moduleId, "CONFIG.ActiveEffect.documentClass.prototype.prepareDerivedData", function (wrapped, ...args) {
        let result = wrapped(...args);
        let mark = effectMark(this);
        let heightened = mark && this.parent?.uuid === mark.actorUuid;
        let transmuted = this.flags?.["midi-qol"]?.castData?.mmmTransmutedSpell;
        if (!this.id || (!heightened && !transmuted)) return result;
        this.changes = this.changes.map((change, i) => {
            if (change.key.startsWith("flags.midi-qol.ActivityOverTime")) return {...change,
                value: this.uuid + (heightened ? ".MMMHeightenedActivity." : ".MMMTransmutedActivity.") + i};
            if (!change.key.startsWith("flags.midi-qol.OverTime")) return change;
            let value = String(change.value);
            if (transmuted) value = transmuteOvertime(value, transmuted);
            if (!heightened) return {...change, value};
            if (value.includes('data-mmm-heightened="' + this.uuid + '"')) return change;
            let sep = value.includes("#") ? "#" : ",";
            let parts = value.split(sep);
            let flavor = parts.findLast(part => /^\s*chatFlavor\s*=/.test(part))?.split("=").slice(1).join("=") ?? "";
            return {...change, value: value + sep + "chatFlavor=" + flavor + '<span hidden data-mmm-heightened="' + this.uuid + '"></span>'};
        });
        return result;
    }, "WRAPPER");
    libWrapper.register(moduleId, "CONFIG.ActiveEffect.documentClass.prototype.getEmbeddedDocument", function (wrapped, type, id, ...args) {
        if (type !== "MMMHeightenedActivity" && type !== "MMMTransmutedActivity") return wrapped(type, id, ...args);
        return repeatActivity(this, id);
    }, "MIXED");
});

async function repeatActivity(effect, index) {
    let reference = effect._source.changes[index]?.value;
    if (!reference) return;
    let activity = await fromUuid(reference) ?? MidiQOL.getItemFromEffectOrigin(effect.origin)?.system.activities.find(a => a.identifier === reference);
    if (!activity) return;
    let updates = transmutedDamageUpdates(activity.item, effect.flags?.["midi-qol"]?.castData?.mmmTransmutedSpell);
    let mark = effectMark(effect);
    if (mark && effect.parent?.uuid === mark.actorUuid) updates["flags." + moduleId + ".heightenedSpell"] = mark;
    if (!Object.keys(updates).length) return activity;
    let item = activity.item.clone(updates, {keepId: true});
    return item.system.activities.get(activity.id);
}
