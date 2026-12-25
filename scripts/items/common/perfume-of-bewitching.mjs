import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";
import {labels, pick, warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";

async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    let target = workflow.targets.first();
    if (workflow.targets.size !== 1 || !target?.actor || target.actor === workflow.actor) return warn("Select the creature you want to influence.");
    let options = {ability: "cha", rolls: [{options: {advantage: true}}]};
    if (workflow.activity.id === "52a602ada414308f") {
        if (target.actor.system.details.type?.value !== "humanoid" || !(target.actor.system.details.cr <= 1))
            return warn("Choose a humanoid of challenge rating 1 or lower.");
        let key = await pick(workflow, "Which Charisma check?", [["Charisma", "cha"], ...labels(CONFIG.DND5E.skills).filter(([, k]) => CONFIG.DND5E.skills[k].ability === "cha")]);
        if (key === "cha") await workflow.actor.rollAbilityCheck(options);
        else if (key) await workflow.actor.rollSkill({...options, skill: key});
    } else {
        let distance = workflow.token && distanceInFeet(chrisPremades.utils.tokenUtils.getDistance(workflow.token, target), workflow.token.document.parent);
        if (distance == null || !(distance >= 0 && distance <= 5)) return warn("The creature must be within 5 feet.");
        await workflow.actor.rollSkill({...options, skill: workflow.activity.id === "47ba5c4d65c9ad8a" ? "dec" : "per"});
    }
    return true;
}

registerItemMacros({
    identifier: "mmmCommonPerfumeOfBewitching",
    name: "Perfume of Bewitching",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmPerfumeOfBewitchingAction",
    name: "Perfume of Bewitching",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});

registerItemMacros({
    identifier: "mmmPerfumeOfBewitchingLegacyAction",
    name: "Perfume of Bewitching (Legacy)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit}
    ]}
});
