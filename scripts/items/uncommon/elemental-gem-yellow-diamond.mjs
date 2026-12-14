import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareElementalGem, finishElementalGem} from "../../lib/utilities/token.mjs?mmm=2fbf96c57a942fd1079a";

function breakGem(context) {
    return prepareElementalGem(context, "Earth Elemental", "Compendium.dnd5e.actors24.Actor.mmEarthElemental");
}

registerItemMacros({
    identifier: "mmmUncommonElementalGemYellowDiamond",
    name: "Elemental Gem (Yellow Diamond)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: breakGem},
        {pass: "rollFinished", priority: 50, macro: finishElementalGem}
    ]}
});
