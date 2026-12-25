import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareElementalGem, finishElementalGem} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";

function breakGem(context) {
    return prepareElementalGem(context, "Water Elemental", "Compendium.dnd5e.actors24.Actor.mmWaterElemental");
}

registerItemMacros({
    identifier: "mmmUncommonElementalGemEmerald",
    name: "Elemental Gem (Emerald)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: breakGem},
        {pass: "rollFinished", priority: 50, macro: finishElementalGem}
    ]}
});
