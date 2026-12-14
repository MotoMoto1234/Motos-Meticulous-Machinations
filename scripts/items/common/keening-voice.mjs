import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";
import {warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

async function checkWail(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let victim = workflow.targets.first();
    if (workflow.targets.size !== 1 || !workflow.token || !victim?.actor) return warn("Select one creature within 60 feet that can hear the wail.");
    if (victim.actor.statuses.has("deafened")) return warn("That creature is deafened.");
    let distance = distanceInFeet(chrisPremades.utils.tokenUtils.getDistance(workflow.token, victim), workflow.token.document.parent);
    if (!(distance >= 0 && distance <= 60)) return warn("The wail reaches 60 feet.");
}

Hooks.on("dnd5e.preRollAttackV2", config => {
    let activity = config.subject;
    if (activity.id !== "56e035a97f1e113c" || !activity.item.flags["chris-premades"]?.macros?.midi?.item?.includes("mmmKeeningWail")) return;
    let skill = activity.actor.system.prepareSkill("prf", {ability: "cha"});
    let bonus = Number.isNumeric(skill.prof.term) ? skill.total : skill.total + " + " + skill.prof.term;
    (config.rolls[0].data ??= {}).toHit = bonus;
});

registerItemMacros({
    identifier: "mmmCommonKeeningVoice",
    name: "Keening Voice",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmKeeningWail",
    name: "Keening Voice",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkWail}
    ]}
});
