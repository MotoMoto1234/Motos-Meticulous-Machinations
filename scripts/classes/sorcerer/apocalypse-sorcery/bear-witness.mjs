import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {moduleId} from "../metamagic-preferences.mjs?mmm=c2c558221e75cd487e16";
import {isInnateSorcery} from "../metamagic-options.mjs?mmm=c2c558221e75cd487e16";
import {accelerate} from "../quickened-spell.mjs?mmm=c2c558221e75cd487e16";

let identifier = "bearWitness";
let syncing = new WeakMap();
let plans = new WeakMap();
let pending = new WeakMap();

function witness(actor) {
    return actor.itemTypes.feat.find(item => item.flags?.["chris-premades"]?.info?.identifier === identifier);
}

function active(actor) {
    return actor.appliedEffects.findLast(effect => !effect.disabled && !effect.isSuppressed && isInnateSorcery(actor, effect));
}

async function reconcile(actor) {
    let feature = witness(actor);
    let parent = feature && active(actor);
    let children = actor.effects.filter(effect => effect.flags[moduleId]?.bearWitnessParent);
    let keep = parent && children.find(child => child.flags[moduleId].bearWitnessParent === parent.uuid &&
        child.origin === feature.uuid && !child.disabled);
    let stale = children.filter(child => child !== keep && actor.effects.has(child.id));
    if (stale.length) await actor.deleteEmbeddedDocuments("ActiveEffect", stale.map(child => child.id));
    if (!parent || keep || parent !== active(actor) || feature !== witness(actor)) return;
    let data = feature.effects.find(effect => effect.id === "5brPIhxKjNwKV7gR" || effect.flags[moduleId]?.bearWitnessTemplate)?.toObject();
    if (!data) return;
    delete data._id;
    data.origin = feature.uuid;
    data.flags[moduleId] = {bearWitnessParent: parent.uuid};
    let child = await chrisPremades.utils.effectUtils.createEffect(actor, data, {parentEntity: parent, animate: false});
    if (child && (parent !== active(actor) || feature !== witness(actor)) && actor.effects.has(child.id)) await child.delete();
}

function sync(actor) {
    if (!actor || !chrisPremades.utils.socketUtils.isTheGM()) return;
    if (!syncing.has(actor)) syncing.set(actor, new foundry.utils.Semaphore(1));
    return syncing.get(actor).add(reconcile, actor);
}

function effectChanged({trigger}) {
    let actor = trigger.entity.actor;
    if (actor && isInnateSorcery(actor, trigger.target)) return sync(actor);
}

registerItemMacros({
    identifier, name: "Bear Witness", version: "1.0",
    effect: [{pass: "actorCreated", priority: 50, macro: effectChanged}],
    item: ["created", "deleted", "itemMedkit"].map(pass => ({pass, priority: 50, macro: ({trigger}) => sync(trigger.entity.actor)}))
});

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"].config ?? {};
    for (let key of Object.keys(next)) if (Object.hasOwn(old, key)) next[key] = old[key];
});

Hooks.on("updateActiveEffect", (effect, changes) => {
    if (!Object.hasOwn(changes, "disabled")) return;
    let actor = effect.parent?.documentName === "Actor" ? effect.parent : effect.parent?.actor;
    if (actor && witness(actor) && isInnateSorcery(actor, effect)) return sync(actor);
});

function scrollFor(activity) {
    let item = activity.item;
    if (activity.type === "cast" || activity.isOverTimeFlag || activity.midiProperties?.automationOnly) return;
    if (item.type === "spell" && item.flags.dnd5e?.cachedFor) item = item.system.linkedActivity?.item;
    else if (item.flags.dnd5e?.spellLevel?.value == null) return;
    if (item?.type !== "consumable" || item.system.type.value !== "scroll") return;
    return activity.actor.items.get(item.id);
}

function available(actor, effect) {
    if (!effect || effect.flags[moduleId]?.recitedScripture || (actor.inCombat && MidiQOL.hasUsedBonusAction(actor))) return false;
    let prior = pending.get(effect);
    return !prior || prior.aborted || (prior.itemCardUuid && MidiQOL.Workflow.getWorkflow(prior.id) !== prior);
}

function turn(actor) {
    let combat = game.combat;
    if (!actor.inCombat || !combat?.started) return "";
    if (combat.combatant?.actor?.uuid !== actor.uuid) return null;
    return [combat.uuid, combat.round, combat.turn, combat.combatant.id].join("/");
}

function valid(workflow, plan) {
    let actor = workflow.actor;
    return !workflow.aborted && turn(actor) === plan.turn && actor.items.get(plan.scroll.id) === plan.scroll && witness(actor) === plan.feature &&
        active(actor) === plan.effect && available(actor, plan.effect);
}

async function offer(workflow, usage, scroll, feature, effect) {
    let activity = workflow.activity;
    let plan = {feature, effect, scroll, id: activity.id, turn: turn(workflow.actor)};
    let escape = foundry.utils.escapeHTML;
    let choice = await foundry.applications.api.DialogV2.wait({
        window: {title: "Bear Witness · Recite Scripture", icon: "fa-solid fa-eye"},
        classes: ["mmm-inscription"], position: {width: 470}, modal: false, rejectClose: false,
        content: `<section class="mmm-scribe"><header><i class="fa-solid fa-scroll"></i>
            <div><small>Innate Sorcery · Once this activation</small><h2>${escape(workflow.item.name)}</h2></div></header>
            <p>Read this spell as a Bonus Action. Casting normally keeps Recite Scripture available.</p></section>`,
        buttons: [{action: "cancel", label: "Cast Normally", default: true},
            {action: "recite", label: "Cast as Bonus Action", icon: "fa-solid fa-bolt"}]
    });
    if (choice == null) return false;
    if (choice !== "recite") return;
    if (!valid(workflow, plan) || activity.effectiveActivationType !== "action") {
        ui.notifications.warn("Recite Scripture is no longer available. Start the cast again.");
        return false;
    }
    plans.set(workflow, plan);
    accelerate(activity);
    (usage.midiOptions.proceedChecks ??= {}).checkBonusAction = true;
}

let offered = new WeakSet();
Hooks.on("midi-qol.preTargetingV2", ({workflow, usage}) => {
    let activity = workflow.activity, options = workflow.workflowOptions;
    if (!activity?.item || !workflow.actor || workflow.aborted || offered.has(workflow) || activity.effectiveActivationType !== "action" ||
        Number(activity.activation.value ?? 1) !== 1 || options.mmmQuickenedSpell || options.isTriggered ||
        options.triggeringWorkflowId || options.isOverTime || options.castUsesBonusAction || options.castUsesReaction ||
        options.isReaction || options["chris-premades"]?.multiWorkflowAttack !== undefined || usage.midiOptions?.notBonusAction) return;
    let scroll = scrollFor(activity);
    if (!scroll || scroll.flags[moduleId]?.metamagic === "Quickened") return;
    let actor = workflow.actor, feature = witness(actor);
    if (!feature || turn(actor) === null) return;
    let effect = active(actor);
    if (!available(actor, effect) || chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)) return;
    offered.add(workflow);
    return offer(workflow, usage, scroll, feature, effect);
});

Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    let plan = plans.get(config.workflow);
    if (!plan || plan.id !== activity.id || plan.prepared === activity) return;
    plan.prepared = activity;
    accelerate(activity);
    let scale = activity._prepareUsageScaling.bind(activity);
    activity._prepareUsageScaling = async (usage, card, item) => {
        await scale(usage, card, item);
        let scaled = item.system.activities.get(plan.id);
        accelerate(scaled);
        let consume = scaled.consume.bind(scaled);
        scaled.consume = async (cast, message) => {
            scaled.consume = consume;
            let accepted = false;
            try {
                let result = await consume(cast, message);
                accepted = result !== false;
                return result;
            } finally {
                if (!accepted && pending.get(plan.effect) === cast.workflow) pending.delete(plan.effect);
            }
        };
    };
});

Hooks.on("dnd5e.preActivityConsumption", (activity, config, message) => {
    let plan = plans.get(config.workflow);
    if (!plan || plan.id !== activity.id) return;
    if (!valid(config.workflow, plan)) {
        ui.notifications.warn("Recite Scripture changed before casting. The scroll was preserved.");
        return false;
    }
    accelerate(activity);
    foundry.utils.setProperty(message, "data.flags." + moduleId + ".quickenedActivity", activity.id);
});

Hooks.on("dnd5e.activityConsumption", (activity, config) => {
    let plan = plans.get(config.workflow);
    if (!plan || plan.id !== activity.id) return;
    if (!valid(config.workflow, plan)) return false;
    pending.set(plan.effect, config.workflow);
});

async function animate(workflow, feature) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !workflow.token || !itemUtils.getConfig(feature, "playAnimation")) return;
        let opacity = Math.clamp(Number(itemUtils.getConfig(feature, "animationOpacity")) / 100, 0, 1);
        if (!opacity) return;
        let sequence = new Sequence(), count = 0;
        for (let [key, scale] of [["scriptureCircle", 2.1], ["scriptureRune", 1.4]]) {
            let file = itemUtils.getConfig(feature, key)?.trim();
            if (!file || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) continue;
            let part = sequence.effect().file(file).atLocation(workflow.token).scaleToObject(scale)
                .opacity(opacity).duration(2000).fadeIn(180).fadeOut(500);
            if (key === "scriptureCircle") part.belowTokens();
            let card = workflow.chatCard;
            if (card?.whisper?.length) part.forUsers([...new Set([...card.whisper, ...(!card.blind ? [game.user.id] : [])])]);
            count++;
        }
        if (count) await sequence.play();
    } catch (error) {
        console.warn("Recite Scripture animation unavailable.", error);
    }
}

Hooks.on("midi-qol.premades.preCleanup", workflow => {
    let plan = plans.get(workflow);
    if (plan && pending.get(plan.effect) === workflow) pending.delete(plan.effect);
    plans.delete(workflow);
});

Hooks.on("midi-qol.premades.postPreambleComplete", async workflow => {
    let plan = plans.get(workflow);
    if (!plan || !workflow.itemUseComplete || workflow.aborted || pending.get(plan.effect) !== workflow) return;
    plans.delete(workflow);
    try {
        if (active(workflow.actor) !== plan.effect) return;
        await plan.effect.setFlag(moduleId, "recitedScripture", true);
        void animate(workflow, plan.feature);
    } finally {
        pending.delete(plan.effect);
    }
});
