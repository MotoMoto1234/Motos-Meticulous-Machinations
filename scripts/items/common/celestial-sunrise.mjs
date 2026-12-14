import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=2fbf96c57a942fd1079a";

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
