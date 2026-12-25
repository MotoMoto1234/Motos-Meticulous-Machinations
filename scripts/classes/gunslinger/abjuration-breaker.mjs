import {notifyUser, registerNotice} from "../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {animate, counterMage, moduleId} from "./risk.mjs?mmm=4f20b322f76d35425579";

let attacks = new WeakMap();
let lifetime = 300000;
let equipment = ["equipment", "weapon", "tool", "consumable", "container"];
let effectsByActor = new WeakMap();
let reactionGuards = new WeakMap();
let notice = "counterMageReaction";

function relevant(actor) {
    if (!actor?.effects?.size) return;
    let cached = effectsByActor.get(actor);
    if (cached?.index && cached.index === actor.identifiedItems && cached.size === actor.effects.size) return cached;
    let entry = {index: actor.identifiedItems, size: actor.effects.size, markers: [], shots: []};
    for (let effect of actor.effects.values()) {
        let flags = effect.flags?.[moduleId];
        if (flags?.breakerUntil) entry.markers.push(effect);
        if (flags?.antimagicShot) entry.shots.push(effect);
    }
    if (entry.index) effectsByActor.set(actor, entry);
    return entry;
}

function disrupted(actor) {
    return relevant(actor)?.markers.some(effect => !effect.disabled && effect.flags[moduleId].breakerUntil > game.time.serverTime);
}

function magical(item) {
    if (!equipment.includes(item?.type)) return false;
    let data = item.system;
    return data.properties?.has("mgc") || data.magicalBonus || data.armor?.magicalBonus ||
        item.effects?.some(effect => effect.type === "enchantment" && !effect.disabled);
}

function suppressedSource(effect, actor) {
    if (effect.flags[moduleId]?.breakerUntil || effect.statuses?.has("concentrating")) return false;
    if (effect.parent?.type === "spell" || magical(effect.parent) || Number.isInteger(effect.flags.dnd5e?.spellLevel) ||
        effect.flags.dae?.itemData?.type === "spell") return true;
    let cast = globalThis.chrisPremades?.utils?.effectUtils?.getCastData(effect);
    for (let uuid of new Set([effect.origin, cast?.itemUuid, effect.flags.dae?.itemUuid])) {
        if (!uuid) continue;
        let source = globalThis.MidiQOL?.getItemFromEffectOrigin?.(uuid);
        if (source?.type === "spell" || (source?.actor === actor && magical(source))) return true;
    }
    return false;
}

function protection(actor) {
    if (disrupted(actor)) return "suppress";
    for (let effect of actor.effects.values()) {
        if (!effect.disabled && suppressedSource(effect, actor)) return "suppress";
    }
    let reaction = false;
    for (let item of actor.items.values()) {
        if (magical(item) || item.effects?.some(e => e.transfer && !e.disabled && suppressedSource(e, actor))) return "suppress";
        if (!reaction && item.system.activities?.some(a => (item.type === "spell" || a.type === "cast") &&
            a.activation?.type?.startsWith("reaction"))) reaction = true;
    }
    return reaction ? "reaction" : "plain";
}

function guard(actor, key, remote = false) {
    let guards = reactionGuards.get(actor);
    if (!guards) reactionGuards.set(actor, guards = new Map());
    if (!guards.has(key)) guards.set(key, remote ? setTimeout(() => guards.delete(key), lifetime) : null);
}

registerNotice(notice, (sender, data) => {
    if (typeof data?.id !== "string" || data.id.length > 64 || typeof data.target !== "string") return;
    let actor = fromUuidSync(data.target, {strict: false});
    if (actor?.documentName !== "Actor" || !actor.isOwner) return;
    let key = sender.id + ":" + data.id;
    if (data.end) {
        let guards = reactionGuards.get(actor);
        clearTimeout(guards?.get(key));
        return guards?.delete(key);
    }
    if (typeof data.source !== "string") return;
    let source = fromUuidSync(data.source, {strict: false});
    if (source?.documentName !== "Actor" || !source.testUserPermission(sender, "OWNER") || !counterMage(source)) return;
    guard(actor, key, true);
});

function sendGuard(user, data) {
    if (!user.active) return;
    try {
        notifyUser(user.id, notice, data);
    } catch (error) {
        console.warn("Could not synchronize the Counter-Mage reaction restriction", error);
    }
}

function guardReactions(scope, actor, remote) {
    guard(actor, scope);
    scope.guarded.set(actor, actor.identifiedItems);
    if (!remote) return;
    let data = {id: foundry.utils.randomID(), target: actor.uuid, source: scope.item.actor.uuid};
    for (let user of game.users.values()) {
        if (!user.active || user.id === game.user.id || !actor.testUserPermission(user, "OWNER")) continue;
        sendGuard(user, data);
        scope.notices.push({user, data});
    }
}

function suppressed(wrapped) {
    if (wrapped()) return true;
    let actor = this.parent?.documentName === "Item" ? this.parent.actor : this.parent;
    return !!disrupted(actor) && suppressedSource(this, actor);
}

function* applicable(effects, actor) {
    for (let effect of effects) if (!suppressedSource(effect, actor)) yield effect;
}

Hooks.once("setup", () => {
    libWrapper.register(moduleId, "CONFIG.ActiveEffect.documentClass.prototype.isSuppressed", suppressed, "WRAPPER");
    libWrapper.register(moduleId, "CONFIG.Actor.documentClass.prototype.allApplicableEffects", function (wrapped, ...args) {
        let effects = wrapped(...args);
        return disrupted(this) ? applicable(effects, this) : effects;
    }, "WRAPPER");
    for (let type of equipment) {
        libWrapper.register(moduleId, "CONFIG.Item.dataModels." + type + ".prototype.magicAvailable",
            function (wrapped) {return wrapped() && !disrupted(this.parent?.actor);}, "WRAPPER");
    }
});

async function restore(workflow, scope = attacks.get(workflow)) {
    if (!scope || attacks.get(workflow) !== scope) return;
    attacks.delete(workflow);
    clearTimeout(scope.timer);
    for (let actor of scope.guarded.keys()) reactionGuards.get(actor)?.delete(scope);
    for (let {user, data} of scope.notices) sendGuard(user, {...data, end: true});
    for (let effect of scope.effects) {
        if (!effect.parent.effects.has(effect.id)) continue;
        try {
            await chrisPremades.utils.genericUtils.remove(effect);
        } catch (error) {
            console.warn("Could not remove Abjuration-Breaker", error);
        }
    }
}

for (let event of ["preAbort", "preCleanup", "RollComplete"]) {
    Hooks.on("midi-qol." + event, workflow => {
        if (attacks.has(workflow)) return restore(workflow);
    });
}

async function disrupt(workflow, mode, item) {
    if (workflow.aborted || !workflow.activity?.attack || !workflow.activity.getActionType) return;
    let current = attacks.get(workflow);
    if (!["rwak", "rsak"].includes(workflow.activity.getActionType(mode))) {
        if (current) await restore(workflow);
        return;
    }
    if (current && current.targets.size === workflow.targets.size &&
        [...workflow.targets].every(target => current.targets.get(target.actor?.uuid) === target &&
            (!current.guarded.has(target.actor) || current.guarded.get(target.actor) === target.actor.identifiedItems))) return current;
    let targets = new Map();
    for (let target of workflow.targets) {
        if (target.actor) targets.set(target.actor.uuid, target);
    }
    if (current) await restore(workflow);
    if (!targets.size) return;
    let scope = {effects: [], targets, item, guarded: new Map(), notices: []};
    attacks.set(workflow, scope);
    scope.timer = setTimeout(() => restore(workflow, scope), lifetime);
    try {
        for (let target of targets.values()) {
            if (workflow.aborted || scope !== attacks.get(workflow)) return restore(workflow, scope);
            let needed = protection(target.actor);
            if (needed !== "suppress") {
                guardReactions(scope, target.actor, needed === "reaction");
                continue;
            }
            let marker = await chrisPremades.utils.effectUtils.createEffect(target.actor, {
                name: "Counter-Mage · Abjuration-Breaker", img: item.img, origin: item.uuid, transfer: false,
                duration: {seconds: 60}, changes: [], flags: {dae: {stackable: "multi"},
                    [moduleId]: {breakerUntil: game.time.serverTime + lifetime}},
                description: "<p>Spells and magic item powers are suppressed for this ranged attack. Spell reactions are unavailable.</p>"
            }, {animate: false});
            if (!marker) throw new Error("Could not create the suppression effect.");
            if (scope !== attacks.get(workflow)) {
                await chrisPremades.utils.genericUtils.remove(marker);
                return;
            }
            scope.effects.push(marker);
        }
        return scope;
    } catch (error) {
        await restore(workflow, scope);
        console.warn("Abjuration-Breaker", error);
        ui.notifications.warn("Abjuration-Breaker could not suppress magic. Resolve this attack’s magical modifiers manually.");
    }
}

function playBreaker(workflow, scope) {
    if (!scope || scope.played || workflow.aborted) return;
    scope.played = true;
    for (let target of scope.targets.values()) void animate(scope.item, workflow.token, target, workflow, "breakerAnimation");
}

Hooks.on("midi-qol.preCheckHits", workflow => {
    if (!workflow.attackRoll) return;
    let item = attacks.get(workflow)?.item ?? counterMage(workflow.actor);
    if (!item) return;
    return disrupt(workflow, workflow.attackMode ?? workflow.activity?.attackMode, item).then(scope => playBreaker(workflow, scope));
});

export function withAbjurationBreaker(wrapped, config, ...args) {
    let workflow = config?.workflow;
    let item = workflow?.activity?.attack && counterMage(workflow.actor);
    if (!item) return wrapped(config, ...args);
    return attack(workflow, item, wrapped, config, args);
}

async function attack(workflow, item, wrapped, config, args) {
    let scope = await disrupt(workflow, config.attackMode ?? workflow.attackMode ?? workflow.activity.attackMode, item);
    let rolls;
    try {
        if (workflow.aborted) return [];
        rolls = await wrapped(config, ...args);
        if (rolls?.length) playBreaker(workflow, scope);
        return rolls;
    } finally {
        if (!rolls?.length || workflow.aborted) await restore(workflow, scope);
    }
}

function magicAction(activity) {
    let activation = activity.activation;
    if (activation?.type === "magic" || activity.flags?.[moduleId]?.magicAction) return true;
    if (activation?.type !== "action") return false;
    if (/^magic$/i.test(activation.condition?.trim())) return true;
    let text = [activation.condition, activity.name, activity.description?.chatFlavor];
    if (activity.item.system.activities?.size === 1) text.push(activity.item.system.description?.value);
    return text.some(value => /\bmagic action\b/i.test(value?.replace(/<[^>]+>/g, "") ?? ""));
}

function blocked(activity, reaction = false) {
    let item = activity?.item;
    let actor = item?.actor;
    if (!actor?.effects || item.flags?.["midi-qol"]?.isConcentrationCheck) return;
    let spell = item.type === "spell" || activity.type === "cast";
    if (relevant(actor)?.shots.some(e => e.active &&
        (e.duration.remaining ?? 1) > 0) && (spell || magicAction(activity))) return "Antimagic Shot";
    if (spell && (reaction || activity.activation?.type?.startsWith("reaction")) &&
        (reactionGuards.get(actor)?.size || disrupted(actor))) return "Abjuration-Breaker";
    if (disrupted(actor) && magical(item) && !(item.type === "weapon" && activity.type === "attack" && !reaction)) return "Abjuration-Breaker";
}

function checkUse(activity) {
    let reason = blocked(activity);
    if (!reason) return;
    ui.notifications.warn(reason + " prevents using " + activity.item.name + ".");
    return false;
}

Hooks.on("dnd5e.preUseActivity", checkUse);
Hooks.on("midi-qol.preTargeting", ({activity}) => checkUse(activity));
Hooks.on("midi-qol.ReactionFilter", (activities, options, type, references) => {
    for (let i = activities.length - 1; i >= 0; i--) {
        if (!blocked(activities[i], true)) continue;
        activities.splice(i, 1);
        references.splice(i, 1);
    }
});
