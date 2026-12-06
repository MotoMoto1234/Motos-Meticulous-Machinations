import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {active, effect, moduleId, state} from "../../legendary-consumables.mjs";

async function drinkGreaterRejuvenationPotion(workflow, plan) {
    let {actor} = plan;
    let item = workflow.item;
    if (!active(actor, "rests"))
        await effect(
            actor,
            item,
            "Greater Rejuvenated",
            null,
            {rests: "pending"},
            [],
            {effect: ["mmmPotionRest"]}
        );
}

async function potionRest(marker) {
    if (state(marker)?.rests !== "pending") return;
    let actor = marker.parent;
    let roll = await new Roll("3d6").evaluate();
    let finished = false;
    let hook = Hooks.on("dnd5e.restCompleted", (who, result, config) => {
        if (who.uuid === actor.uuid && config.mmmPotionRest === marker.uuid) finished = true;
    });
    try {
        await actor.longRest({dialog: false, advanceTime: false, mmmPotionRest: marker.uuid});
    } finally {
        Hooks.off("dnd5e.restCompleted", hook);
    }
    if (!finished) {
        await marker.delete();
        ui.notifications.warn("The long rest was interrupted. No Greater Rejuvenation cooldown was applied.");
        return;
    }
    await marker.update({
        name: "Greater Rejuvenated (" + roll.total + " long rests)",
        ["flags." + moduleId + ".rests"]: roll.total
    });
    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({actor}),
        flavor: "Long rests before the next Greater Rejuvenation Potion"
    });
}

Hooks.on("dnd5e.restCompleted", async (actor, result, config) => {
    let marker = active(actor, "rests");
    let count = state(marker)?.rests;
    if (config.type !== "long" || config.mmmPotionRest || !Number.isInteger(count)) return;
    if (count === 1) await marker.delete();
    else
        await marker.update({
            name: "Greater Rejuvenated (" + (count - 1) + " long rests)",
            ["flags." + moduleId + ".rests"]: count - 1
        });
});

export {drinkGreaterRejuvenationPotion, potionRest};

export let greaterRejuvenationPotionActivities = {rollFinished: drinkGreaterRejuvenationPotion};

async function onPreparepotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.preparePotion(workflow);
}

async function onDrinkpotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.drinkPotion(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryGreaterRejuvenationPotion",
    name: "Greater Rejuvenation Potion",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPreparepotion},
            {pass: "rollFinished", priority: 50, macro: onDrinkpotion}
        ]
    }
});

registerItemMacros({
    identifier: "mmmPotionRest",
    name: "Potion rest",
    effect: [
        {pass: "created", priority: 50, macro: async ({trigger}) => { await potionRest(trigger.entity); }}
    ]
});
