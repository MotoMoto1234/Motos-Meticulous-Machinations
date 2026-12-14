let resolved = new WeakSet();

export async function impact({workflow, macroItem: ammunition}) {
    if (workflow.aborted || !workflow.activity?.attack || !ammunition?.uuid ||
        workflow.ammunition?.uuid !== ammunition.uuid || resolved.has(workflow)) return;

    let save = ammunition.system.activities.get(ammunition.flags["chris-premades"].activityIdentifiers.wallopingImpact);
    if (!save) return;
    let targets = new Map();
    for (let token of [...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])]) {
        let actor = token.actor;
        if (!actor || actor.type === "vehicle" || chrisPremades.utils.actorUtils.typeOrRace(actor) === "object") continue;
        targets.set(actor.uuid, token.document.uuid);
    }
    if (!targets.size) return;

    resolved.add(workflow);
    await MidiQOL.completeActivityUse(save, {
        consume: false,
        midiOptions: {
            targetUuids: [...targets.values()],
            ignoreUserTargets: true,
            workflowOptions: {targetConfirmation: "none"}
        }
    }, {configure: false});
}
