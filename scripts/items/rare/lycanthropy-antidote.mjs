import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {finishAntidote} from "../shared/antidote-cures.mjs?mmm=809d70322e7e450942f5";
import {prepareLycanthropy} from "../uncommon/blood-of-the-lycanthrope-antidote.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmRareLycanthropyAntidote",
    name: "Lycanthropy Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareLycanthropy, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
        {pass: "rollFinished", priority: 50, macro: finishAntidote, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
    ]}
});
