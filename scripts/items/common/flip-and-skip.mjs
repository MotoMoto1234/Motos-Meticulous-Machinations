import {checkFeedTarget as checkFeedRecipient} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function onDexterityAcrobatics({trigger}) {
    let {rollUtils} = chrisPremades.utils;
    if (!trigger.entity.active || trigger.entity.parent !== trigger.actor || trigger.skillId !== "acr" || trigger.roll.options.mmmFlipAndSkip) return;
    let rolled = trigger.roll.data.abilityId === "dex";
    let onSheet = trigger.roll.data.skills.acr.ability === "dex";
    if (rolled === onSheet) return;
    let result = await rollUtils.addToRoll(trigger.roll, rolled ? 3 : -3);
    result.options.mmmFlipAndSkip = true;
    return result;
}

registerItemMacros({
    identifier: "mmmCommonFlipAndSkip",
    name: "Flip and Skip",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});

registerItemMacros({
    identifier: "mmmCommonFlipAndSkipFlipAndSkipEffect",
    name: "Flip and Skip",
    skill: [
        {pass: "bonus", priority: 50, macro: onDexterityAcrobatics}
    ]
});
