import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {utils} from "../../legendary-consumables.mjs";

async function drinkPotionofLegendaryHealing(workflow, plan) {
    let {actor} = plan;
    let hp = actor.system.attributes.hp;
    let max = hp.effectiveMax ?? hp.max;
    let updates = {"system.attributes.hp.value": max};
    if (hp.value > max / 2) updates["system.attributes.hp.temp"] = Math.max(hp.temp ?? 0, Math.floor(max / 2));
    await utils().genericUtils.update(actor, updates);
}

export {drinkPotionofLegendaryHealing};

export let potionofLegendaryHealingActivities = {rollFinished: drinkPotionofLegendaryHealing};

async function onPreparepotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.preparePotion(workflow);
}

async function onDrinkpotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.drinkPotion(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryPotionOfHealing",
    name: "Potion of Healing",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPreparepotion},
            {pass: "rollFinished", priority: 50, macro: onDrinkpotion}
        ]
    }
});
