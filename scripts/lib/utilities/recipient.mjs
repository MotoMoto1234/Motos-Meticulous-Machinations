let resolved = new WeakSet();

export function requireRecipient({workflow}) {
    if (workflow.targets.size === 1 && workflow.targets.first()?.actor) return;
    ui.notifications.warn("Choose one creature for " + workflow.item.name + ".");
    return true;
}

export function takeRecipient(workflow) {
    if (workflow.aborted || resolved.has(workflow) || workflow.targets.size !== 1) return;
    let recipient = workflow.targets.first()?.actor;
    if (recipient) resolved.add(workflow);
    return recipient;
}

export async function checkFeedTarget({workflow}) {
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient || recipient.uuid === workflow.actor.uuid) {
        ui.notifications.warn("Feed To Other requires exactly one creature other than yourself.");
        return true;
    }
}

let drinkers = new WeakMap();

function activityRecipient(workflow) {
    if (workflow.activity.target.affects.type === "self") return workflow.actor;
    if (workflow.targets.size === 1) return workflow.targets.first()?.actor;
}

export function checkIntake(context) {
    if (context.workflow.aborted) return true;
    if (context.workflow.activity.target.affects.type !== "self") return checkFeedTarget(context);
}

export async function prepareIntake(context) {
    if (await checkIntake(context)) return true;
    drinkers.set(context.workflow, activityRecipient(context.workflow));
}

export function takeDrinker(workflow) {
    let recipient = drinkers.get(workflow);
    drinkers.delete(workflow);
    if (!workflow.aborted && recipient === activityRecipient(workflow)) return recipient;
}

let itemUses = new WeakMap();

export async function stageItemUse(context, choose) {
    if (await checkIntake(context)) return true;
    let {workflow} = context;
    let actor = activityRecipient(workflow);
    let template = workflow.item.effects?.contents?.[0];
    let use = {actor, seconds: template?.duration.seconds, changes: Array.from(template?.changes ?? []),
        flags: {...template?.flags["motos-meticulous-machinations"]?.commonEffect}};
    if (await choose?.(workflow, use)) return true;
    if (workflow.aborted || actor !== activityRecipient(workflow)) return true;
    itemUses.set(workflow, use);
}

export function takeItemUse(workflow) {
    let use = itemUses.get(workflow);
    itemUses.delete(workflow);
    if (use && !workflow.aborted && use.actor === activityRecipient(workflow)) return use;
}
