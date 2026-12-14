import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareElementalGem, finishElementalGem} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";

function breakGem(context) {
    return prepareElementalGem(context, "Air Elemental", "Compendium.dnd5e.actors24.Actor.mmAirElemental00");
}

registerItemMacros({
    identifier: "mmmUncommonElementalGemBlueSapphire",
    name: "Elemental Gem (Blue Sapphire)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: breakGem},
        {pass: "rollFinished", priority: 50, macro: finishElementalGem}
    ]}
});
