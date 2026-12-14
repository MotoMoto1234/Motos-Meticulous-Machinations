import {checkFeedTarget as checkFeedRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function onIntelligenceInvestigation({trigger}) {
    let {rollUtils} = chrisPremades.utils;
    if (!trigger.entity.active || trigger.entity.parent !== trigger.actor || trigger.skillId !== "inv" || trigger.roll.options.mmmDetectivesTonic) return;
    let rolled = trigger.roll.data.abilityId === "int";
    let onSheet = trigger.roll.data.skills.inv.ability === "int";
    if (rolled === onSheet) return;
    let result = await rollUtils.addToRoll(trigger.roll, rolled ? 3 : -3);
    result.options.mmmDetectivesTonic = true;
    return result;
}

registerItemMacros({
    identifier: "mmmCommonDetectivesTonic",
    name: "Detective's Tonic",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});

registerItemMacros({
    identifier: "mmmCommonDetectivesTonicDetectivesTonicEffect",
    name: "Detective's Tonic",
    skill: [
        {pass: "bonus", priority: 50, macro: onIntelligenceInvestigation}
    ]
});
