import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";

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
