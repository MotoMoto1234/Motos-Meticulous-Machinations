export async function checkFeedTarget({workflow}) {
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient || recipient.uuid === workflow.actor.uuid) {
        ui.notifications.warn("Feed To Other requires exactly one creature other than yourself.");
        return true;
    }
}
