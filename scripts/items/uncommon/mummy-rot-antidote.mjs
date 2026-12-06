import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onDrinkYourself({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.mummyRotAntidote.prepare(workflow);
}

async function onDrinkYourselfEvent({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.mummyRotAntidote.finish(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonMummyRotAntidote",
    name: "Mummy Rot Antidote",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onDrinkYourself, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
            {pass: "rollFinished", priority: 50, macro: onDrinkYourselfEvent, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
        ]
    }
});
