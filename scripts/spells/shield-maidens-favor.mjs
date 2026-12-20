import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {castReaction, favorChoices} from "../game-mechanics/reaction-casts.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {confirmed, qualifiedDamageTotal, reduceCalculatedDamage, rollAudience} from "../lib/utilities/damage.mjs?mmm=c2c558221e75cd487e16";
import {animate} from "./necromancy-animation.mjs?mmm=c2c558221e75cd487e16";

let title = "Shield-Maiden’s Favor";
let feature = "shieldMaidensFavor";
let activityId = "3yOmlh7efHCxI98t";
let handled = new WeakMap();

function matchesFilters(item, workflow, target, row) {
    let config = item.flags["chris-premades"].config ?? {};
    let hp = target.actor.system.attributes.hp;
    let max = hp.effectiveMax ?? hp.max;
    let conditions = [];
    if (config.criticalOnly) conditions.push(!!workflow.isCritical);
    if (config.lowHPOnly) conditions.push(max > 0 && hp.value * 100 < max * Number(config.hpPercent ?? 50));
    if (config.heavyHitOnly) conditions.push(max > 0 && row.healingAdjustedTotalDamage * 100 > max * Number(config.damagePercent ?? 25));
    if (config.dropsToZero) conditions.push(row.oldHP > 0 && row.newHP <= 0);
    return !conditions.length || (config.filterMode === "any" ? conditions.some(Boolean) : conditions.every(Boolean));
}

function candidates(scene, target, viewer, workflow, row) {
    let choices = new Map();
    for (let document of scene.tokens) {
        let source = document.object;
        let actor = source?.actor;
        if (!actor || choices.has(actor.uuid) || (actor === target.actor && source !== target) ||
            (document.hidden && !viewer?.isGM)) continue;
        for (let item of actor.items) {
            if (item.flags?.["chris-premades"]?.info?.identifier !== feature || !matchesFilters(item, workflow, target, row)) continue;
            let activity = item.system.activities.get(activityId);
            if (!favorChoices(activity, source, target).length) continue;
            choices.set(actor.uuid, {source, activity, item, hidden: document.hidden});
            break;
        }
    }
    return choices;
}

async function offer({trigger, workflow, ditem: row}) {
    let target = trigger.targetToken ?? trigger.token;
    let scene = target?.document?.parent;
    let recipient = target?.actor;
    if (!scene || !recipient || !game.users.activeGM?.active || !row?.damageDetail || !workflow.activity?.attack ||
        !workflow.attackRoll || !row.wasHit || row.isHit === false || row.damageSelector === "otherDamage" ||
        row.targetUuid !== target.document.uuid || !["character", "npc"].includes(recipient.type)) return;
    let phase = workflow.currentAction;
    let combat = game.combat;
    let round = combat?.round, turn = combat?.turn;
    let hiddenTarget = target.document.hidden;
    let current = () => !workflow.aborted && workflow.currentAction === phase && game.combat === combat &&
        combat?.round === round && combat?.turn === turn && scene.tokens.get(target.id)?.object === target &&
        target.actor === recipient && !recipient.statuses.has("dead") && target.document.hidden === hiddenTarget &&
        confirmed(workflow).has(target) && row.healingAdjustedTotalDamage > 0 && qualifiedDamageTotal(row.damageDetail) > 0;
    if (!current()) return;
    let seen = handled.get(workflow);
    if (!seen) handled.set(workflow, seen = new Set());
    if (seen.has(row.targetUuid)) return;
    let {mode, viewers} = rollAudience(workflow);
    let session = promptSession(recipient, current);
    if (hiddenTarget || mode === "blindroll") session.userId = game.users.activeGM.id;
    session.rollMode = hiddenTarget ? "blindroll" : mode;
    let viewer = game.users.get(session.userId);
    let choices = candidates(scene, target, viewer, workflow, row);
    if (!choices.size) return;
    seen.add(row.targetUuid);
    let self = recipient.uuid;
    let choice = self;
    if (!choices.has(self) || choices.size > 1) {
        let options = [...choices].map(([uuid, {source}]) => [
            uuid === self ? "Cast it myself" : "Ask " + source.name, uuid, {image: source.document.texture?.src}
        ]);
        options.push(["Take the damage", "decline"]);
        choice = await buttons(session, title,
            "<p>Who should interpose a shield? The caster chooses whether to spend a Reaction and a spell slot.</p>",
            options, {reaction: {feature, stage: choices.has(self) ? "available" : "request", img: choices.values().next().value.item.img}});
    }
    let selected = choices.get(choice);
    if (!selected) return;
    let {source, activity, item, hidden} = selected;
    let ready = () => current() && scene.tokens.get(source.id)?.object === source && source.document.hidden === hidden &&
        source.actor?.uuid === choice && source.actor.items.get(item.id) === item && item.system.activities.get(activityId) === activity &&
        matchesFilters(item, workflow, target, row) && favorChoices(activity, source, target).length > 0;
    if (!ready()) return;
    let owner = promptSession(source.actor, ready);
    let concealed = hidden || hiddenTarget;
    if (concealed) owner.userId = game.users.activeGM.id;
    owner.rollMode = concealed ? "blindroll" : mode;
    let escape = foundry.utils.escapeHTML;
    let subject = choice === self ? "You are about to take damage." :
        `<strong>${escape(target.name)}</strong> requests your shield.`;
    let slots = favorChoices(activity, source, target);
    let request = {sourceUuid: source.document.uuid, privateRoll: !!viewers || concealed};
    let spend = {activityUuid: activity.uuid, targetUuid: row.targetUuid, sourceUuid: request.sourceUuid, request};
    let key = await buttons(owner, title,
        `<p>${subject} Spend <strong>${escape(source.name)}’s Reaction</strong> to reduce this damage?</p>`,
        [...slots.map(slot => [slot.label, slot.key]), ["Decline", "decline"]],
        {spend, reaction: {feature, stage: "owner", img: item.img}});
    let choiceSlot = slots.find(slot => slot.key === key);
    if (!choiceSlot || !ready() || !favorChoices(activity, source, target).some(slot =>
        slot.key === key && slot.formula === choiceSlot.formula)) return;
    let result = await castReaction(activity, target, key, {shieldMaidensFavorRequest: request}, spend.proof);
    if (!result || result.formula !== choiceSlot.formula || !current()) return;
    let roll = await new Roll(choiceSlot.formula).evaluate({allowInteractive: false});
    if (!current()) return;
    let reduction = Math.max(0, Math.min(roll.total, row.healingAdjustedTotalDamage));
    if (reduction) reduceCalculatedDamage(recipient, row, reduction, title);
    if (concealed || source.document.hidden) {
        viewers = game.users.filter(user => user.isGM && (!viewers || viewers.includes(user.id))).map(user => user.id);
        mode = "blindroll";
    }
    if (viewers && !viewers.length) return;
    if (!item.flags.autoanimations?.isEnabled) void animate(item, source, target, "impact", viewers);
    await roll.toMessage({
        speaker: ChatMessage.implementation.getSpeaker({token: source.document}),
        whisper: viewers ?? [],
        flavor: `${title} prevents ${reduction} damage to ${escape(target.name)}.`
    }, {rollMode: viewers && !viewers.includes(game.user.id) ? "blindroll" : mode});
}

function checkCast({config}) {
    if (config.midiOptions?.workflowOptions?.shieldMaidensFavorRequest) return;
    ui.notifications.warn(title + " is offered when you or an eligible ally is about to take damage.");
    return true;
}

registerItemMacros({
    identifier: "mmmShieldMaidensFavor", name: title,
    midi: {
        item: [{pass: "preTargeting", priority: 50, macro: checkCast}],
        actor: [
            {pass: "targetApplyDamage", priority: 81, macro: offer},
            {pass: "sceneApplyDamage", priority: 81, macro: offer}
        ]
    }
});
