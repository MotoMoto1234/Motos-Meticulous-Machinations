import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onPlacecloud({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.uncommon.placeCloud(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonPoisonPopper",
    name: "Poison Popper",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onPlacecloud, activities: ["mmmThrowFruit"]}
        ]
    }
});
