import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmCommonCelestialSunrise",
    name: "Celestial Sunrise (Common)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({
    identifier: "mmmCelestialMouthLight",
    name: "Celestial Sunrise · Mouth Light",
    effect: [
        {pass: "created", priority: 50, macro: startPotionLight},
        {pass: "deleted", priority: 50, macro: endPotionLight}
    ]
});
