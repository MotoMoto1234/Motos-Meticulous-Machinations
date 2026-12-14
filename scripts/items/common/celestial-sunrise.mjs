import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";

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
