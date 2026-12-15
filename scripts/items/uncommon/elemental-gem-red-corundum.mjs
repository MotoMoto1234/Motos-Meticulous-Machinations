import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {prepareElementalGem, finishElementalGem} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";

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
