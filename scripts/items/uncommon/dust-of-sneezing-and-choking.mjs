import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {remove, restoration} from "../../uncommon-consumables.mjs";

async function restoreBreathing(w, e, token) {
    if (!restoration(w, e, token, "lesser-restoration")) return;
    await remove(e);
}

export {restoreBreathing};

async function onExcludeimmune({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.uncommon.excludeImmune(workflow);
}

async function onRestorebreathing({workflow, trigger}) {
    await restoreBreathing(workflow, trigger.entity, trigger.token);
}

registerItemMacros({
    identifier: "mmmUncommonDustOfSneezingAndChoking",
    name: "Dust of Sneezing and Choking",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger},
            {pass: "preambleComplete", priority: 50, macro: onExcludeimmune}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonDustOfSneezingAndChokingSneezingAndSuffocatingEffect",
    name: "Dust of Sneezing and Choking",
    midi: {
        actor: [
            {pass: "targetRollFinished", priority: 50, macro: onRestorebreathing}
        ]
    }
});
