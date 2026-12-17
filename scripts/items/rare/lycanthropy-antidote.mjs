import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {finishAntidote} from "../shared/antidote-cures.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareLycanthropy} from "../uncommon/blood-of-the-lycanthrope-antidote.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmRareLycanthropyAntidote",
    name: "Lycanthropy Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareLycanthropy, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
        {pass: "rollFinished", priority: 50, macro: finishAntidote, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
    ]}
});
