import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";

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
