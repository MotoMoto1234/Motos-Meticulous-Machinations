import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {prepareElementalGem, finishElementalGem} from "../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";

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
