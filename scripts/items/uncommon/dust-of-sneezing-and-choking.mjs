import {state, remove, restoration} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function restoreBreathing(w, e, token) {
    if (!restoration(w, e, token, "lesser-restoration")) return;
    await remove(e);
}

function onExcludeimmune({workflow}) {
    let exempt = state(workflow.item).uncommon?.immune;
    if (exempt) for (let t of workflow.targets)
        if (exempt.includes(chrisPremades.utils.actorUtils.typeOrRace(t.actor))) workflow.targets.delete(t);
}

async function onRestorebreathing({workflow, trigger}) {
    await restoreBreathing(workflow, trigger.entity, trigger.token);
}

registerItemMacros({
    identifier: "mmmUncommonDustOfSneezingAndChoking",
    name: "Dust of Sneezing and Choking",
    midi: {
        item: [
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
