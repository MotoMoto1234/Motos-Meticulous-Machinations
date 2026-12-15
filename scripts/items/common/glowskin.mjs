import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmCommonGlowskin",
    name: "Glowskin",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({
    identifier: "mmmGlowskinLight",
    name: "Glowskin",
    effect: [
        {pass: "created", priority: 50, macro: startPotionLight},
        {pass: "deleted", priority: 50, macro: endPotionLight}
    ]
});
