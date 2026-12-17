import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {pick} from "../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {confirmed} from "../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {claim} from "../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function iceShard({workflow}) {
    if (workflow.aborted || !workflow.attackRoll || !claim(workflow, "mmmIceShard")) return;
    let damage = chrisPremades.utils.activityUtils.getActivityByIdentifier(workflow.item, "ethereal");
    if (!damage) return;
    let manual = MidiQOL.configSettings().autoCheckHit === "none";
    let hits = confirmed(workflow);
    for (let target of workflow.targets) {
        if (!target.actor) continue;
        if (manual) {
            let name = foundry.utils.escapeHTML(target.name);
            let answer = await pick(workflow, `<p>Did the attack hit ${name}?</p>`, [["Hit", "hit"], ["Miss", "miss"]]);
            if (answer !== "miss") continue;
        } else if (hits.has(target)) continue;
        await MidiQOL.completeActivityUse(damage, {consume: false, midiOptions: {
            configureDialog: false, ignoreUserTargets: true, targetUuids: [target.document.uuid],
            workflowOptions: {autoRollDamage: "always", autoFastDamage: true, noProvokeReaction: true}
        }}, {configure: false});
    }
}

registerItemMacros({
    identifier: "mmmIceShard", name: "Ice Shard",
    midi: {item: [{pass: "rollFinished", activities: ["attack"], priority: 50, macro: iceShard}]}
});
