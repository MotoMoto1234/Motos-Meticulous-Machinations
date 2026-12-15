import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {createItemEffect, findItemEffect, state} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";

function prepare(context) {
    return stageItemUse(context, (workflow, {actor}) => {
        if (findItemEffect(actor, "rests"))
            return warn("This creature is still recovering from a Greater Rejuvenation Potion.");
        if (!game.users.activeGM) return warn("An active GM is needed to resolve this potion.");
    });
}

async function drink({workflow}) {
    let use = takeItemUse(workflow);
    if (!use || findItemEffect(use.actor, "rests")) return;
    await createItemEffect(use.actor, workflow.item, {
        name: "Greater Rejuvenated",
        flags: {rests: "pending"},
        macros: {effect: ["mmmPotionRest"]}
    });
}

function setCooldown(marker, rests) {
    return marker.update({
        name: "Greater Rejuvenated (" + rests + " long rests)",
        ["flags." + moduleId + ".rests"]: rests
    });
}

async function potionRest({trigger: {entity: marker}}) {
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
    await setCooldown(marker, roll.total);
    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({actor}),
        flavor: "Long rests before the next Greater Rejuvenation Potion"
    });
}

Hooks.on("dnd5e.restCompleted", async (actor, result, config) => {
    if (config.type !== "long" || config.mmmPotionRest) return;
    let marker = findItemEffect(actor, "rests");
    let count = state(marker)?.rests;
    if (!Number.isInteger(count)) return;
    if (count === 1) await marker.delete();
    else await setCooldown(marker, count - 1);
});

registerItemMacros({
    identifier: "mmmLegendaryGreaterRejuvenationPotion",
    name: "Greater Rejuvenation Potion",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepare},
            {pass: "rollFinished", priority: 50, macro: drink}
        ]
    }
});

registerItemMacros({
    identifier: "mmmPotionRest",
    name: "Potion rest",
    effect: [
        {pass: "created", priority: 50, macro: potionRest}
    ]
});
