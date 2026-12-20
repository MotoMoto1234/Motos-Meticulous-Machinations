import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {finishAntidote} from "../shared/antidote-cures.mjs?mmm=c2c558221e75cd487e16";
import {prepareLycanthropy} from "../uncommon/blood-of-the-lycanthrope-antidote.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmRareLycanthropyAntidote",
    name: "Lycanthropy Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareLycanthropy, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
        {pass: "rollFinished", priority: 50, macro: finishAntidote, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
    ]}
});
