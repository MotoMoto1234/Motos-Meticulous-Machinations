import {checkFeedTarget as checkFeedRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function onWisdomPerception({trigger}) {
    let {rollUtils} = chrisPremades.utils;
    if (!trigger.entity.active || trigger.entity.parent !== trigger.actor || trigger.skillId !== "prc" || trigger.roll.options.mmmSensoriusMaximus) return;
    let rolled = trigger.roll.data.abilityId === "wis";
    let onSheet = trigger.roll.data.skills.prc.ability === "wis";
    if (rolled === onSheet) return;
    let result = await rollUtils.addToRoll(trigger.roll, rolled ? 3 : -3);
    result.options.mmmSensoriusMaximus = true;
    return result;
}

registerItemMacros({
    identifier: "mmmCommonSensoriusMaximus",
    name: "Sensorius Maximus",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});

registerItemMacros({
    identifier: "mmmCommonSensoriusMaximusSensoriusMaximusEffect",
    name: "Sensorius Maximus",
    skill: [
        {pass: "bonus", priority: 50, macro: onWisdomPerception}
    ]
});
