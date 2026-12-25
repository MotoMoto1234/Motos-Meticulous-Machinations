import {transmutedDamageUpdates} from "./transmuted-damage.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";

export function twinnedTargetChanges(activity, count, type) {
    let source = activity._source.target;
    let path = source.override ? "system.activities." + activity.id + ".target.affects." : "system.target.affects.";
    return {[path + "count"]: String(count), [path + "type"]: type};
}

export function extendMatchingEffect(effect, plan) {
    let {seconds, rounds, turns} = effect._source.duration;
    if (seconds === plan.original) effect.updateSource({"duration.seconds": plan.seconds});
    else if (!seconds && !turns && rounds * CONFIG.time.roundTime === plan.original) {
        effect.updateSource({"duration.rounds": plan.seconds / CONFIG.time.roundTime});
    }
}

Hooks.once("ready", () => {
    libWrapper.register(moduleId, "CONFIG.ChatMessage.documentClass.prototype.getAssociatedActivity", function (wrapped, ...args) {
        let activity = wrapped(...args);
        if (!activity) return activity;
        let range = this.getFlag(moduleId, "distantSpellRange");
        let duration = this.getFlag(moduleId, "extendedSpell");
        let changes = transmutedDamageUpdates(activity.item, this.getFlag(moduleId, "transmutedSpell"));
        let twin = this.getFlag(moduleId, "twinnedSpell");
        if (twin?.id === activity.id) {
            Object.assign(changes, twinnedTargetChanges(activity, twin.count, twin.type));
            changes["flags.dnd5e.scaling"] = twin.scaling;
        }
        let prefix = "system.activities." + activity.id + ".";
        if (this.getFlag(moduleId, "quickenedActivity") === activity.id) {
            changes[prefix + "activation.type"] = "bonus";
            changes[prefix + "activation.value"] = 1;
            changes[prefix + "activation.override"] = true;
            if (activity.item.system?.activation) {
                changes["system.activation.type"] = "bonus";
                changes["system.activation.value"] = 1;
            }
        }
        if (range?.id === activity.id) {
            changes["system.range.units"] = changes[prefix + "range.units"] = range.units;
            changes["system.range.value"] = changes[prefix + "range.value"] = String(range.value);
            changes[prefix + "range.override"] = true;
        }
        if (duration?.activityUuid === activity.uuid && duration.seconds > duration.original) {
            changes["system.duration.units"] = changes[prefix + "duration.units"] = duration.units;
            changes["system.duration.value"] = changes[prefix + "duration.value"] = String(duration.value);
            changes[prefix + "duration.override"] = true;
        }
        if (!Object.keys(changes).length) return activity;
        let item = activity.item.clone(changes, {keepId: true});
        if (changes[prefix + "duration.override"]) {
            for (let effect of item.effects) extendMatchingEffect(effect, duration);
        }
        return item.system.activities.get(activity.id);
    }, "WRAPPER");
});
