import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {grantConsumableAction, moduleId} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {checkFeedTarget} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";

let recipients = new WeakMap();
let spent = new WeakSet();
let spending = new WeakSet();

function drinker(workflow) {
    return workflow.activity.id === "b8495264baf33150" ? workflow.targets.first()?.actor : workflow.actor;
}

async function prepare(context) {
    let {workflow} = context;
    if (workflow.aborted) return true;
    if (workflow.activity.id === "b8495264baf33150" && await checkFeedTarget(context)) return true;
    recipients.set(workflow, drinker(workflow));
}

async function drink({workflow}) {
    let actor = recipients.get(workflow);
    recipients.delete(workflow);
    if (!actor || workflow.aborted || actor !== drinker(workflow) ||
        (workflow.activity.id === "b8495264baf33150" && workflow.targets.size !== 1)) return;
    let feature = foundry.utils.deepClone(workflow.item.flags[moduleId].reactionAction);
    let effect = await grantConsumableAction(actor, workflow.item, feature, {
        flags: {[moduleId]: {repeatDose: Boolean(actor.flags[moduleId]?.marilith)}}
    });
    if (effect) await chrisPremades.utils.genericUtils.update(actor, {["flags." + moduleId + ".marilith"]: true});
}

async function reactionEffect(workflow) {
    let parent = await fromUuid(workflow.item.flags[moduleId].grantEffect);
    if (parent?.active && parent.parent.uuid === workflow.actor.uuid) return parent;
}

async function allowReaction({workflow}) {
    if (!await reactionEffect(workflow)) return warn("The extra reaction has expired.");
}

async function takeReaction({workflow}) {
    if (workflow.aborted || spent.has(workflow)) return;
    spent.add(workflow);
    let effect = await reactionEffect(workflow);
    if (!effect || spending.has(effect)) return;
    spending.add(effect);
    try {
        await MidiQOL.removeReactionUsed(workflow.actor, true);
        await chrisPremades.utils.genericUtils.remove(effect);
    } finally {
        spending.delete(effect);
    }
}

async function afterDose({trigger}) {
    let effect = trigger.entity;
    if (!effect.flags[moduleId]?.repeatDose) return;
    let data = foundry.utils.deepClone(effect.flags[moduleId].lethargy);
    data.origin = effect.origin;
    if (game.combat?.started) {
        data.duration = {};
        data.flags.dae.specialDuration = ["turnEnd", "combatEnd"];
    }
    await chrisPremades.utils.effectUtils.createEffect(effect.parent, data);
}

function preventAction({workflow}) {
    if (["action", "bonus"].includes(workflow.activity.activation.type) ||
        workflow.activity.activation.type?.startsWith("reaction")) return warn("Bloody Marilith lethargy prevents this action.");
}

Hooks.on("dnd5e.restCompleted", async (actor, result, config) => {
    if (!actor.flags[moduleId]?.marilith) return;
    if ((config?.type ?? result.type) === "long" || result.longRest)
        await chrisPremades.utils.genericUtils.update(actor, {["flags." + moduleId + ".marilith"]: false});
});

registerItemMacros({
    identifier: "mmmCommonBloodyMarilith",
    name: "Bloody Marilith",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: drink}
    ]}
});

registerItemMacros({
    identifier: "mmmMarilithReaction",
    name: "Take Extra Reaction",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: allowReaction},
        {pass: "rollFinished", priority: 50, macro: takeReaction}
    ]}
});

registerItemMacros({identifier: "mmmMarilithAfterDose", name: "Bloody Marilith",
    effect: [{pass: "deleted", priority: 50, macro: afterDose}]});
registerItemMacros({identifier: "mmmMarilithLethargy", name: "Bloody Marilith Lethargy",
    midi: {actor: [{pass: "preItemRoll", priority: 50, macro: preventAction}]}});
