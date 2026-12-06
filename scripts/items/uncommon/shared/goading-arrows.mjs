export async function applyGoadHit(w, ammo, target) {
    let activity = ammo.system.activities.get(ammo.flags["chris-premades"].activityIdentifiers.ammunitionRider);
    await MidiQOL.completeActivityUse(activity, {consume: false, midiOptions: {
        targetUuids: [target.document.uuid], ignoreUserTargets: true, workflowOptions: {targetConfirmation: "none"}
    }}, {configure: false});
}

export let goadAmmunition = {creature: true, damage: true, postRollFinished: applyGoadHit};
