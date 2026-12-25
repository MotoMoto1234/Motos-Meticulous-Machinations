import {currentClientId, registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let plans = new WeakMap();
let approvals = new Map();
let curing = new WeakSet();

function warn(message) {
    ui.notifications.warn(message);
    return true;
}

function eligible(effect) {
    return !effect.transfer && !effect.statuses?.has("concentrating");
}

async function review(user, {itemUuid, activityId, actorUuid}, type, select) {
    let gm = game.users.activeGM;
    if (!gm?.isSelf) return;
    let item = await fromUuid(itemUuid, {strict: false});
    let actor = await fromUuid(actorUuid, {strict: false});
    let activities = item?.flags?.[moduleId]?.[type];
    if (!activities || actor?.documentName !== "Actor" || !item.actor?.testUserPermission(user, "OWNER")) return;
    if (activityId !== (actor.uuid === item.actor.uuid ? activities.drink : activities.feed)) return;

    let valid = () => game.users.activeGM?.isSelf && item.actor?.items.get(item.id) === item;
    let owned = actor.effects.filter(eligible);
    let origins = new Map(owned.map(effect => [effect, effect.origin]));
    let selection = await select(item, actor, owned, {userId: gm.id, valid});
    if (!valid() || !selection) return;
    if (selection.manual || selection.warning) return selection;
    let {effect} = selection;
    if (!effect || actor.effects.get(effect.id) !== effect || !eligible(effect) || effect.origin !== origins.get(effect)) return;

    let key = foundry.utils.randomID();
    let timer = setTimeout(() => approvals.delete(key), 600000);
    approvals.set(key, {userId: user.id, actor, effect, origin: effect.origin, timer});
    return {key, clientId: currentClientId()};
}

registerRequest("cureAntidoteEffect", async (user, key) => {
    let approval = approvals.get(key);
    if (!game.users.activeGM?.isSelf || !approval || approval.userId !== user.id) return false;
    approvals.delete(key);
    clearTimeout(approval.timer);
    let {actor, effect, origin} = approval;
    if (actor.effects.get(effect.id) !== effect || effect.origin !== origin || !eligible(effect) || curing.has(effect)) return false;
    curing.add(effect);
    try {
        await chrisPremades.utils.genericUtils.remove(effect);
        return !actor.effects.has(effect.id);
    } finally {
        curing.delete(effect);
    }
});

function recipient(workflow, activities) {
    if (workflow.activity.id === activities?.drink) return workflow.actor;
    if (workflow.activity.id === activities?.feed && workflow.targets.size === 1) {
        let target = workflow.targets.first()?.actor;
        if (target?.uuid !== workflow.actor.uuid) return target;
    }
}

export function registerAntidoteReview(type, select) {
    registerRequest(type, (user, data) => review(user, data, type, select));
    return function prepareAntidote({workflow}) {
        if (workflow.aborted) return true;
        if (plans.has(workflow)) return plans.get(workflow).pending;
        let activities = workflow.item.flags[moduleId]?.[type];
        let actor = recipient(workflow, activities);
        if (!actor) return warn("Choose one other creature within touch range to receive the antidote.");
        let gm = game.users.activeGM;
        if (!gm) return warn("An active GM is needed to verify the curse. The dose is still available.");

        let plan = {actor, activities, gmId: gm.id};
        plans.set(workflow, plan);
        let data = {itemUuid: workflow.item.uuid, activityId: workflow.activity.id, actorUuid: actor.uuid};
        plan.pending = requestUser(gm.id, type, data).then(approval => {
            if (!approval || workflow.aborted || recipient(workflow, activities)?.uuid !== actor.uuid) return true;
            if (approval.warning) return warn(approval.warning);
            plan.key = approval.key;
            plan.clientId = approval.clientId;
        }).catch(error => {
            console.error("MMM antidote review failed", error);
            return warn("The curse could not be verified. The dose is still available.");
        });
        return plan.pending;
    };
}

export async function finishAntidote({workflow}) {
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!plan?.key || workflow.aborted) return;
    if (game.users.activeGM?.id === plan.gmId && recipient(workflow, plan.activities)?.uuid === plan.actor.uuid) {
        try {
            if (await requestUser(plan.gmId, "cureAntidoteEffect", plan.key, plan.clientId)) return;
        } catch (error) {
            console.error("MMM antidote could not finish the cure", error);
        }
    }
    ui.notifications.warn("Have the GM check the approved curse and resolve the spent antidote.");
}
