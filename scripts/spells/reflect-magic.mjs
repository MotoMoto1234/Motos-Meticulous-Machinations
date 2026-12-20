import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {reactionSlots} from "../game-mechanics/reaction-casts.mjs?mmm=c2c558221e75cd487e16";
import {consumedSlots} from "./counterspell-casting.mjs?mmm=c2c558221e75cd487e16";
import {moduleId, managed} from "./counterspell-data.mjs?mmm=c2c558221e75cd487e16";
import {affected, redirect} from "./reflect-magic-targets.mjs?mmm=c2c558221e75cd487e16";

let identifier = "reflectMagic", cpr = "chris-premades", saveId = "saveReflecMagicI";
let claims = new Map(), busy = new Set(), resolutions = new WeakMap(), payments = new WeakMap();
let escape = value => foundry.utils.escapeHTML(String(value ?? ""));
let isReflect = item => item?.type === "spell" && item.flags?.[cpr]?.info?.identifier === identifier;
let banner = (item, stage) => ({feature: identifier, stage, img: item.img});

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {}, next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

async function play(item, card, phase, reactor, other) {
    if (!globalThis.Sequence) return;
    try {
        let config = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        if (!config("playAnimation")) return;
        let file = config(phase + "File")?.trim(), sound = config(phase + "Sound")?.trim();
        let opacity = Math.clamp(Number(config("opacity")) / 100, 0, 1);
        let volume = Math.clamp(Number(config("volume")) / 100, 0, 1);
        let privateOnly = card?.blind || reactor.document.hidden || other?.document?.hidden;
        let users = privateOnly ? game.users.filter(u => u.isGM).map(u => u.id) :
            card?.whisper?.length ? [...new Set([...card.whisper, game.user.id])] : null;
        if (users?.length === 0) return;
        let sequence = new Sequence(), ready = false;
        if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
            let inward = phase === "intercept";
            let part = sequence.effect().file(file).opacity(opacity).atLocation(inward ? other : reactor)
                .tint(phase === "barrier" ? 0xc7f8ff : 0x89eeff);
            if (other && other !== reactor) part.stretchTo(inward ? reactor : other);
            else part.scaleToObject(1.8);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (sound && volume) {
            let audio = sequence.sound().file(sound).volume(volume);
            if (users) audio.forUsers(users);
            ready = true;
        }
        if (ready) await sequence.play();
    } catch (error) {
        console.warn("Reflect Magic media unavailable", error);
    }
}

function price(item) {
    let {value, denomination} = item.system.price ?? {};
    return value / CONFIG.DND5E.currencies[denomination]?.conversion;
}

function qualifies(item) {
    return item?.system.quantity >= 1 && !item.system.properties?.has("mgc") && ["loot", "equipment", "consumable", "tool"].includes(item.type) &&
        /\bpolished\b/i.test(item.name) && /\bsilver\b/i.test(item.name) && /\bmirrors?\b/i.test(item.name) &&
        Number.isFinite(price(item)) && price(item) >= 100;
}

function mirrorFor(actor) {
    return actor.items.filter(qualifies).sort((a, b) => price(a) - price(b))[0];
}

function available(actor) {
    return !MidiQOL.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false, false) &&
        !game.modules.get(moduleId)?.api?.pawnOfTheWyrd?.reserved(actor);
}

function choices(item) {
    let activity = item.system.activities.get(saveId);
    if (!activity?.canUse || item.flags.dnd5e?.cachedFor || (item.system.method === "spell" && !item.system.prepared)) return [];
    if (!activity.requiresSpellSlot && item.system.uses?.max > 0 && !activity.consumption.targets.length) return [];
    return reactionSlots(activity);
}

async function validate({workflow}) {
    if (workflow.activity.id !== saveId || payments.has(workflow)) return;
    let {actor, item, targets, workflowOptions: options} = workflow;
    let request = options.mmmReflectCast;
    let mirror = request ? actor.items.get(request.mirror) : mirrorFor(actor);
    let [caster] = targets;
    if (targets.size !== 1 || !caster?.actor || caster.actor.uuid === actor.uuid ||
        (request && caster.document.uuid !== request.source)) {
        ui.notifications.warn("Reflect Magic needs the original spellcaster as its only save target.");
        return true;
    }
    if (!qualifies(mirror) || !available(actor)) {
        ui.notifications.warn("Reflect Magic requires a Reaction and a polished silver mirror worth at least 100 GP.");
        return true;
    }
    if (!request) {
        let session = promptSession(actor);
        session.userId = game.user.id;
        let approval = await buttons(session, item.name,
            `<p>Consume one <strong>${escape(mirror.name)}</strong> (${price(mirror)} GP) and roll the caster’s Intelligence save? This standalone cast requires manual resolution of the incoming spell.</p>`,
            [["Cast and consume", "cast"], ["Cancel", "decline"]], {reaction: banner(item, "owner"), rollMode: "gmroll"});
        if (approval !== "cast") return true;
    }
    options.ignoreUserTargets = true;
    payments.set(workflow, {id: mirror.id, source: caster, card: request && game.messages.get(request.cardId)});
}

Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    if (activity.id !== saveId || !isReflect(activity.item)) return;
    let payment = payments.get(usage.workflow), actor = activity.actor;
    let mirror = payment && actor.items.get(payment.id);
    if (!qualifies(mirror) || payment.used || !available(actor) || updates.item.some(change => change._id === mirror.id) ||
        (activity.requiresSpellSlot && !usage.consume?.spellSlot)) {
        ui.notifications.warn("Reflect Magic payment is unavailable. The cast was cancelled.");
        return false;
    }
    payment.used = true;
    updates.item.push({_id: mirror.id, "system.quantity": mirror.system.quantity - 1});
});

Hooks.on("dnd5e.postActivityConsumption", (activity, usage) => {
    let payment = payments.get(usage.workflow);
    if (!payment?.used || payment.played || !usage.workflow.token) return;
    payment.played = true;
    let reactor = usage.workflow.token;
    void play(activity.item, payment.card, "intercept", reactor, payment.source);
    void play(activity.item, payment.card, "barrier", reactor);
});

registerItemMacros({
    identifier: "mmmReflectMagic", name: "Reflect Magic",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: validate}]}
});

registerRequest("claimReflectMagic", (sender, id) => {
    let claim = claims.get(id);
    if (!claim || claim.client !== sender.id || claim.used || !claim.valid()) return false;
    claim.used = true;
    return true;
});

function isCast(item, activity) {
    if (item?.type !== "spell" || !activity || isReflect(item) || activity.isOverTimeFlag ||
        activity.midiProperties?.automationOnly || item.flags?.["midi-qol"]?.syntheticItem) return false;
    return activity.consumption?.spellSlot || (activity.activation?.type === item.system.activation.type &&
        (item.system.level === 0 || ["innate", "atwill"].includes(item.system.method) || !!item.flags?.dnd5e?.cachedFor));
}

async function offer(sender, {sourceId, reactorId, cardId, id}) {
    let source = canvas.tokens.get(sourceId), reactor = canvas.tokens.get(reactorId);
    let actor = reactor?.actor, card = game.messages.get(cardId);
    if (!actor?.isOwner || !source?.actor || actor.uuid === source.actor.uuid || busy.has(actor.uuid) ||
        !card || !isCast(card.getAssociatedItem(), card.getAssociatedActivity()) ||
        card.getAssociatedActor()?.uuid !== source.actor.uuid ||
        (!sender.isGM && (card.author?.id !== sender.id || !ownsActor(sender, source.actor)))) return;
    let item = actor.items.find(entry => isReflect(entry) && choices(entry).length);
    let mirror = mirrorFor(actor);
    if (!item || !mirror || !available(actor)) return;
    let valid = () => !source.destroyed && !reactor.destroyed && actor.items.get(item.id) === item &&
        game.messages.has(cardId) && available(actor) && qualifies(actor.items.get(mirror.id));
    let session = promptSession(actor, valid);
    session.rollMode = "gmroll";
    busy.add(actor.uuid);
    try {
        let slots = choices(item);
        let incoming = source.document.hidden || card.blind || card.whisper?.length ? "An incoming spell" :
            "<strong>" + escape(card.getAssociatedItem().name) + "</strong>";
        let answer = await buttons(session, "Reflect Magic",
            `<p>${incoming} reaches ${escape(reactor.name)}. Spend your Reaction and consume one <strong>${escape(mirror.name)}</strong> (${price(mirror)} GP)?</p><p>If the caster succeeds on an Intelligence save, the spell dissipates. On a failure, you choose its new targets or area.</p>`,
            [...slots.map(slot => [slot.label, slot.key]), ["Let the spell through", "decline"]], {reaction: banner(item, "owner")});
        let cost = slots.find(slot => slot.key === answer);
        if (!cost || !valid() || !await requestUser(sender.id, "claimReflectMagic", id) ||
            !valid() || !choices(item).some(slot => slot.key === cost.key)) return;
        let slot = cost.key !== "innate";
        let target = source.document.uuid;
        let result = await MidiQOL.completeActivityUse(item.system.activities.get(saveId), {
            ...(slot ? {spell: {slot: cost.key}} : {}), scaling: slot ? cost.level - item.system.level : false,
            consume: {spellSlot: slot, resources: true},
            midiOptions: {targetUuids: [target], ignoreUserTargets: true, workflowOptions: {
                mmmReflectCast: {source: target, mirror: mirror.id, cardId}, ignoreUserTargets: true,
                targetConfirmation: "never", castUsesReaction: !!actor.inCombat
            }}
        }, {configure: false});
        if (result?.aborted) return;
        let receipt = result?.chatCard?.system?.deltas ?? result?.chatCard?.getFlag("dnd5e", "use.consumed");
        let paid = receipt?.item?.[mirror.id]?.some(e => e.keyPath === "system.quantity" && e.delta === -1) &&
            (!slot || consumedSlots(result).some(e => e.keyPath === `system.spells.${cost.key}.value`));
        let passed = result?.saves?.has(source), failed = result?.failedSaves?.has(source);
        let outcome = paid && passed !== failed && result.tokenSaves?.[target] ? passed ? "passed" : "failed" : "review";
        return {outcome, itemId: item.id, fallback: session.fallback};
    } finally {
        busy.delete(actor.uuid);
    }
}
registerRequest("offerReflectMagic", offer);

async function stop(workflow, manual) {
    workflow.aborted = true;
    workflow.keepActivityCard = true;
    let jobs = [];
    if (manual) {
        if (workflow.deferredConcentration) jobs.push(workflow.beginDeferredConcentration());
    } else {
        workflow.deferredConcentration = undefined;
        let card = workflow.chatCard;
        let focus = workflow.actor.effects.get(card?.system?.concentration ?? card?.getFlag("dnd5e", "use.concentrationId"));
        if (focus) jobs.push(workflow.actor.endConcentration(focus));
    }
    if (game.combat?.started && game.combat.combatant?.token?.id === workflow.token.id &&
        workflow.activity.activation.type === "action" && !workflow.AoO) {
        jobs.push(workflow.actor.setFlag("midi-qol", "actions", {action: true}));
    }
    if (workflow.itemCardUuid) jobs.push(MidiQOL.Workflow.removeItemCardButtons(workflow.itemCardUuid,
        {removeAllButtons: true, removeDamageButtons: true, removeConfirmButtons: true, removeAllDnd5eButtons: true}));
    let results = await Promise.allSettled(jobs);
    if (results.some(entry => entry.status === "rejected")) ui.notifications.warn("Reflect Magic stopped the spell. Check the card, action and concentration.");
    ui.notifications.info(manual ? "Reflect Magic stopped automatic resolution. Resolve the deflected spell once with the GM." :
        "Reflect Magic dissipated the spell. The casting action and any spent slot are lost.");
    return false;
}

async function review(workflow, item, unknown) {
    let gm = game.users.activeGM;
    if (!gm?.active) return "manual";
    let session = {userId: gm.id, valid: () => !workflow.aborted, rollMode: "gmroll"};
    let message = unknown ? "Check the Reaction, mirror, slot and Intelligence save. Choose the recorded outcome." :
        "The caster failed the save. This spell needs special targeting, the selection was cancelled, or the scene changed.";
    return buttons(session, "Reflect Magic · GM resolution",
        `<p><strong>${escape(workflow.item.name)}</strong> · Level ${Number(workflow.castData?.castLevel ?? workflow.item.system.level)}</p>
        <p>${message}</p><p>Manual resolution stops the original automation. Resolve once from the reflector’s space with the original caster’s statistics and concentration. Do not spend another slot. Closing also stops automation.</p>`,
        unknown ? [["No valid reflection · continue original", "continue"], ["Save succeeded · dissipate", "passed"],
            ["Save failed · redirect", "failed"], ["Resolve manually", "manual"]] : [["Resolve manually", "manual"]],
        {reaction: banner(item, "review")});
}

async function intercept(workflow, candidates) {
    let source = workflow.token, card = workflow.chatCard;
    let combat = game.combat, round = combat?.round, turn = combat?.turn;
    let live = () => !workflow.aborted && !source.destroyed && canvas.scene === source.document.parent &&
        game.combat?.uuid === combat?.uuid && combat?.round === round && combat?.turn === turn;
    for (let reactor of candidates) {
        if (!live()) return;
        let valid = () => live() && !reactor.destroyed && affected(workflow).has(reactor);
        if (!valid()) continue;
        let gm = game.users.activeGM;
        let client = gm?.active && (gm.viewedScene === canvas.scene.id || gm.id === game.user.id) ? gm :
            chrisPremades.utils.socketUtils.firstOwner(reactor.actor);
        if (!client?.active || !ownsActor(client, reactor.actor)) continue;
        let id = foundry.utils.randomID();
        let claim = {client: client.id, valid, used: false};
        claims.set(id, claim);
        let result;
        try {
            result = await requestUser(client.id, "offerReflectMagic", {id, sourceId: source.id, reactorId: reactor.id, cardId: card.id});
        } catch (error) {
            console.warn("Reflect Magic offer interrupted", error);
            if (claim.used) result = {outcome: "review"};
        } finally {
            claims.delete(id);
        }
        if (!claim.used || !result || workflow.aborted) continue;
        let item = reactor.actor.items.get(result.itemId) ?? reactor.actor.items.find(isReflect);
        if (!isReflect(item)) return stop(workflow, true);
        try {
            let outcome = result.outcome === "review" ? await review(workflow, item, true) : result.outcome;
            if (outcome === "continue") continue;
            if (outcome === "passed") {
                void play(item, card, "shatter", reactor);
                return stop(workflow, false);
            }
            if (outcome === "failed") {
                let session = promptSession(reactor.actor, () => live() && !reactor.destroyed);
                session.rollMode = "gmroll";
                if (result.fallback && gm) session.userId = gm.id;
                let destinations = valid() && await redirect(workflow, reactor, item, session);
                if (destinations) {
                    for (let destination of destinations) void play(item, card, "redirect", reactor, destination);
                    ui.notifications.info("Reflect Magic redirected the spell.");
                    return;
                }
                await review(workflow, item, false);
            }
        } catch (error) {
            console.warn("Reflect Magic requires GM resolution", error);
            await review(workflow, item, false).catch(() => {});
        }
        return stop(workflow, true);
    }
}

function onSpell(workflow) {
    if (resolutions.has(workflow)) return resolutions.get(workflow);
    let {workflowOptions: options, token, item, activity} = workflow;
    if (!canvas.ready || !token?.actor || workflow.aborted || !workflow.chatCard || options[managed] ||
        options.mmmReflectCast || options.mmmReflected || options.mmmDualTarget || options.isOverTime ||
        options[cpr]?.multiWorkflowAttack !== undefined || workflow.options?.[cpr]?.multiWorkflowAttack !== undefined ||
        !isCast(item, activity) || chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)) return;
    let possible = canvas.tokens.placeables.filter(t => t.actor && t.actor.uuid !== token.actor.uuid && t.actor.items.some(isReflect));
    if (!possible.length) return;
    let touched = affected(workflow);
    let candidates = possible.filter(t => touched.has(t));
    if (!candidates.length) return;
    options.mmmReflectPending = true;
    let resolution = Promise.resolve().then(() => intercept(workflow, candidates)).finally(() => {
        if (!workflow.aborted) delete options.mmmReflectPending;
    });
    resolutions.set(workflow, resolution);
    return resolution;
}

Hooks.once("ready", () => Hooks.on("midi-qol.prePreambleComplete", onSpell));
