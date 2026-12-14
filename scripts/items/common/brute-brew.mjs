import {checkFeedTarget as checkFeedRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function onStrengthAthletics({trigger}) {
    let {rollUtils} = chrisPremades.utils;
    if (!trigger.entity.active || trigger.entity.parent !== trigger.actor || trigger.skillId !== "ath" || trigger.roll.data.abilityId !== "str" || trigger.roll.options.mmmBruteBrew) return;
    let result = await rollUtils.addToRoll(trigger.roll, 3);
    result.options.mmmBruteBrew = true;
    return result;
}

registerItemMacros({
    identifier: "mmmCommonBruteBrew",
    name: "Brute Brew",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: checkFeedRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});

registerItemMacros({
    identifier: "mmmCommonBruteBrewBruteBrewEffect",
    name: "Brute Brew",
    skill: [
        {pass: "bonus", priority: 50, macro: onStrengthAthletics}
    ]
});
