import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {reactionDistance, reactionSlots} from "../game-mechanics/reaction-casts.mjs?mmm=24370fded662eafe645f";
let nobleSocket;
Hooks.once("socketlib.ready", () => {
    nobleSocket = globalThis.socketlib?.registerModule("motos-meticulous-machinations");
    nobleSocket?.register("offerMachinationsNobleSacrifice", async (uuid, reason, options) => {
        if (game.user.id !== game.users.activeGM?.id) return false;
        return offerNobleSacrifice((await fromUuid(uuid))?.object, reason, options);
    });
});
let nobleId = "nobleSacrifice";
let nobleEscape = value => foundry.utils.escapeHTML(String(value ?? ""));
let nobleWindow = actor => actor.flags["chris-premades"]?.nobleSacrificeWindow;
function nobleCanReach(caster, recipient) {
    if (!caster?.actor || !recipient?.actor || caster.actor.uuid === recipient.actor.uuid) return false;
    if (caster.document.parent?.uuid !== recipient.document.parent?.uuid) return false;
    let disposition = caster.document.disposition;
    if (Math.abs(disposition) !== 1 || disposition !== recipient.document.disposition) return false;
    let distance = reactionDistance(caster, recipient);
    return Number.isFinite(distance) && distance >= 0 && distance <= 30 && chrisPremades.utils.tokenUtils.canSee(caster, recipient);
}
function nobleCanCast(caster, activity, recipient) {
    if (!nobleCanReach(caster, recipient) || !chrisPremades.utils.activityUtils.canUse(activity) || caster.actor.system.attributes.hp.value <= 0) return false;
    if (chrisPremades.utils.actorUtils.hasUsedReaction(caster.actor) || MidiQOL.checkIncapacitated(caster.actor, false, false)) return false;
    let spell = activity.item;
    if (caster.actor.type === "character" && CONFIG.DND5E.spellcasting[spell.system.method]?.prepares && spell.system.prepared === 0) return false;
    return reactionSlots(activity).length > 0;
}

export async function offerNobleSacrifice(recipient, reason, options) {
    let gm = game.users.activeGM;
    if (!gm?.active || !recipient?.actor) return false;
    if (game.user.id !== gm.id) {
        return !!(await nobleSocket?.executeAsUser("offerMachinationsNobleSacrifice", gm.id, recipient.document.uuid, reason, options));
    }
    return nobleOffer(recipient, reason, options);
}

async function nobleOffer(recipient, reason, {verifiedTransition = false} = {}) {
    let victim = recipient?.actor;
    if (!victim || victim.system.attributes.hp.value !== 0) return false;
    if (reason === "dropped" && !verifiedTransition && (victim.statuses.has("dead") || victim.system.attributes.death?.failure >= 3)) return false;
    let key = Symbol.for("world.nobleSacrifice.pending");
    let pending = globalThis[key] ??= new Map();
    if (pending.has(victim.uuid)) return pending.get(victim.uuid);
    let task = nobleResolveOffers(recipient, reason);
    pending.set(victim.uuid, task);
    try {
        return await task;
    } catch (error) {
        console.error("Noble Sacrifice reaction failed", error);
        return victim.system.attributes.hp.value > 0;
    } finally {
        pending.delete(victim.uuid);
    }
}
async function nobleResolveOffers(recipient, reason) {
    let victim = recipient.actor;
    let scene = recipient.document.parent;
    let existing = nobleWindow(victim);
    if (existing?.expiresAt > Date.now()) {
        while (victim.system.attributes.hp.value === 0 && nobleWindow(victim)?.id === existing.id && Date.now() < existing.expiresAt) {
            await chrisPremades.utils.genericUtils.sleep(200);
        }
        return victim.system.attributes.hp.value > 0;
    }
    let candidates = [];
    for (let doc of scene.tokens) {
        let token = doc.object;
        if (!token?.actor?.items || doc.disposition !== recipient.document.disposition) continue;
        let item = token.actor.items.find(spell => spell.type === "spell" && spell.flags["chris-premades"]?.info?.identifier === nobleId);
        let activity = item?.system.activities.get("utilityNobleSacr");
        if (!activity || !nobleCanCast(token, activity, recipient)) continue;
        candidates.push({token, activity, distance: chrisPremades.utils.tokenUtils.getDistance(token, recipient)});
    }
    candidates.sort((a, b) => a.distance - b.distance);
    if (!candidates.length) return false;
    let reactionApi = game.modules.get("motos-meticulous-machinations")?.api;
    let prompts = reactionApi?.prompts;
    let casts = reactionApi?.reactionCasts;
    if (!prompts || !casts || !game.users.activeGM?.active) return false;
    let id = foundry.utils.randomID();
    let targetUuid = recipient.document.uuid;
    try {
        let offered = new Set();
        for (let {token, activity} of candidates) {
            if (victim.system.attributes.hp.value > 0) return true;
            let available = () => victim.system.attributes.hp.value === 0 && nobleCanCast(token, activity, recipient);
            let slots = casts.reactionSlots(activity);
            if (offered.has(token.actor.uuid) || !available() || !slots.length) continue;
            offered.add(token.actor.uuid);
            let session = prompts.promptSession(token.actor, available);
            let loss = Math.floor(token.actor.system.attributes.hp.value / 2);
            let event = {
                dropped: "has just dropped to 0 HP",
                damage: "has reached three death-save failures from damage",
                roll: "has just failed their third death save",
                failure: "has just reached three death-save failures"
            }[reason];
            let slot = await prompts.buttons(session, "Noble Sacrifice - Reaction",
                `<p><strong>${nobleEscape(recipient.name)}</strong> ${event}.</p><p>Use <strong>${nobleEscape(token.name)}’s Reaction</strong> to restore them to <strong>1 HP</strong>. At your current health, you sacrifice <strong>${loss} HP</strong>. You keep your temporary HP.</p>`,
                [...slots.map(({key, label}) => [label, key]), ["Decline", "decline"]],
                {reaction: {feature: nobleId, stage: "owner", img: activity.item.img}});
            if (!available() || !casts.reactionSlots(activity).some(choice => choice.key === slot)) continue;
            await chrisPremades.utils.genericUtils.setFlag(victim, "chris-premades", "nobleSacrificeWindow",
                {id, targetUuid, reason, casterUuid: token.actor.uuid});
            if (!available() || nobleWindow(victim)?.id !== id) continue;
            try {
                await casts.castReaction(activity, recipient, slot, {nobleSacrificeRequest: {id, targetUuid}});
            } catch (error) {
                console.error("Noble Sacrifice reaction cast", error);
            }
        }
        return victim.system.attributes.hp.value > 0;
    } finally {
        if (nobleWindow(victim)?.id === id) await chrisPremades.utils.genericUtils.unsetFlag(victim, "chris-premades", "nobleSacrificeWindow");
    }
}

async function validateSacrifice({workflow}) {
    let prompts = game.modules.get("motos-meticulous-machinations")?.api?.prompts;
    if (!prompts) return true;
    let target = workflow.targets.first();
    if (workflow.targets.size !== 1 || target?.actor?.system.attributes.hp?.value !== 0 || !nobleCanCast(workflow.token, workflow.activity, target)) {
        ui.notifications.warn("Noble Sacrifice requires an eligible ally at 0 HP within 30 feet, an available Reaction, and the ability to cast.");
        return true;
    }
    let request = workflow.workflowOptions?.nobleSacrificeRequest;
    if (request) {
        let window = nobleWindow(target.actor);
        if (request.targetUuid !== target.document.uuid || request.id !== window?.id
            || window.casterUuid !== workflow.actor.uuid || Date.now() >= window.expiresAt) {
            ui.notifications.warn("The Noble Sacrifice reaction window has closed.");
            return true;
        }
    } else {
        let gm = game.users.activeGM;
        if (!gm?.active) {
            ui.notifications.warn("The GM confirms manual Noble Sacrifice casts.");
            return true;
        }
        let phase = workflow.currentAction;
        let valid = () => !workflow.aborted && workflow.currentAction === phase && workflow.targets.has(target) &&
            target.actor.system.attributes.hp.value === 0 && nobleCanCast(workflow.token, workflow.activity, target);
        let session = prompts.promptSession(workflow.actor, valid);
        session.userId = gm.id;
        let loss = Math.floor(workflow.actor.system.attributes.hp.value / 2);
        let confirmed = await prompts.buttons(session, "Noble Sacrifice - Confirm Trigger",
            `<p>Confirm that <strong>${nobleEscape(target.name)}</strong> just dropped to 0 HP or just reached their third death-save failure.</p>
            <p><strong>${nobleEscape(workflow.token.name)}</strong> spends a Reaction to restore the creature to 1 HP and loses <strong>${loss} HP</strong> at their current health.</p>`,
            [["Confirm Immediate Trigger", "yes"], ["Cancel", "cancel"]],
            {reaction: {feature: nobleId, stage: "confirm", subtitle: "A Moment to Intervene", img: workflow.item.img}});
        if (confirmed !== "yes" || !valid()) return true;
    }
    workflow.nobleSacrificeTarget = target.document.uuid;
}

let resolved = new WeakSet();

async function resolveSacrifice({workflow}) {
    if (workflow.aborted || !workflow.nobleSacrificeTarget || workflow.targets.size !== 1) return;
    let target = workflow.targets.first();
    if (target.document.uuid !== workflow.nobleSacrificeTarget || target.actor.system.attributes.hp.value !== 0) return;
    let reactor = workflow.actor;
    let recipient = target.actor;
    let request = workflow.workflowOptions?.nobleSacrificeRequest;
    let window = nobleWindow(recipient);
    if (request && (!window || request.id !== window.id || window.casterUuid !== reactor.uuid || Date.now() >= window.expiresAt)) return;
    let current = reactor.system.attributes.hp.value;
    if (current <= 0 || !nobleCanReach(workflow.token, target)) return;
    if (resolved.has(workflow)) return;
    resolved.add(workflow);
    let sacrificed = Math.floor(current / 2);
    let paid = current - sacrificed;
    async function refund() {
        if (sacrificed && reactor.system.attributes.hp.value === paid) {
            await chrisPremades.utils.genericUtils.update(reactor, {"system.attributes.hp.value": current});
        }
    }
    try {
        if (sacrificed) {
            await chrisPremades.utils.genericUtils.update(reactor, {"system.attributes.hp.value": paid});
            if (reactor.system.attributes.hp.value !== paid) throw Error("HP sacrifice could not be confirmed");
        }
        if (recipient.system.attributes.hp.value !== 0) {
            await refund();
            return;
        }
        let updates = {"system.attributes.hp.value": 1};
        if (recipient.system.attributes.death) {
            updates["system.attributes.death.success"] = 0;
            updates["system.attributes.death.failure"] = 0;
        }
        await chrisPremades.utils.genericUtils.update(recipient, updates);
        if (recipient.system.attributes.hp.value !== 1) throw Error("Recipient restoration could not be confirmed");
    } catch (error) {
        if (recipient.system.attributes.hp.value === 0) await refund();
        console.error("Noble Sacrifice HP transfer", error);
        ui.notifications.warn("Noble Sacrifice needs GM review. Check both creatures' HP and the spell slot.");
        return;
    }
    try {
        let statuses = new Set(["bleeding-out", "stable", "dead", "unconscious"]);
        let names = new Set(["bleeding out", "stable", "dead", "unconscious"]);
        let ids = new Set(CONFIG.statusEffects.filter(status => statuses.has(status.id) && status._id).map(status => status._id));
        let effects = recipient.effects.filter(effect => !effect.flags["chris-premades"]?.endureCollapse
            && (names.has(effect.name.toLowerCase()) || ids.has(effect.id) ||
                Array.from(effect.statuses).some(status => statuses.has(status))));
        if (effects.length) await chrisPremades.utils.genericUtils.deleteEmbeddedDocuments(recipient, "ActiveEffect", effects.map(effect => effect.id));
        for (let combat of game.combats) {
            for (let combatant of combat.combatants) {
                if (combatant.actor?.uuid === recipient.uuid && combatant.defeated) await chrisPremades.utils.genericUtils.update(combatant, {defeated: false});
            }
        }
    } catch (error) {
        console.error("Noble Sacrifice status cleanup", error);
        ui.notifications.warn("Noble Sacrifice restored HP. The GM should review any remaining dying or defeated state.");
    }
    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({actor: reactor, token: workflow.token}),
        content: `<p><strong>Noble Sacrifice:</strong> ${nobleEscape(reactor.name)} gives up <strong>${sacrificed} HP</strong>. ${nobleEscape(target.name)} returns to <strong>1 HP</strong>.</p>`
    });
    if (!chrisPremades.utils.itemUtils.getConfig(workflow.item, "playAnimation")) return;
    try {
        let asset = chrisPremades.utils.itemUtils.getConfig(workflow.item, "rescueAnimation");
        if (asset && (!asset.startsWith("jb2a.") || Sequencer.Database.entryExists(asset))) {
            void new Sequence().effect().file(asset).atLocation(target).scaleToObject(1.5).play()
                .catch(error => console.warn("Noble Sacrifice animation could not play", error));
        }
    } catch (error) {
        console.warn("Noble Sacrifice animation could not play", error);
    }
}

registerItemMacros({
    identifier: "mmmNobleSacrifice", name: "Noble Sacrifice",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: validateSacrifice},
        {pass: "rollFinished", priority: 50, macro: resolveSacrifice}]}
});
