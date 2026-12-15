import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {finishAntidote} from "../shared/antidote-cures.mjs?mmm=e2c636f045d744196ea5";
import {prepareLycanthropy} from "../uncommon/blood-of-the-lycanthrope-antidote.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmRareLycanthropyAntidote",
    name: "Lycanthropy Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareLycanthropy, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
        {pass: "rollFinished", priority: 50, macro: finishAntidote, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
    ]}
});
