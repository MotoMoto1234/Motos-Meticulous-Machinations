import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {finishAntidote} from "../shared/antidote-cures.mjs?mmm=24370fded662eafe645f";
import {prepareLycanthropy} from "../uncommon/blood-of-the-lycanthrope-antidote.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmRareLycanthropyAntidote",
    name: "Lycanthropy Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareLycanthropy, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
        {pass: "rollFinished", priority: 50, macro: finishAntidote, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
    ]}
});
