import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareElementalGem, finishElementalGem} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";

function breakGem(context) {
    return prepareElementalGem(context, "Fire Elemental", "Compendium.dnd5e.actors24.Actor.mmFireElemental0");
}

registerItemMacros({
    identifier: "mmmUncommonElementalGemRedCorundum",
    name: "Elemental Gem (Red Corundum)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: breakGem},
        {pass: "rollFinished", priority: 50, macro: finishElementalGem}
    ]}
});
