import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareElementalGem, finishElementalGem} from "../../lib/utilities/token.mjs?mmm=2fbf96c57a942fd1079a";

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
