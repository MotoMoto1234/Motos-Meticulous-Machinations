import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

import {pick} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

async function prepareWatch(w, p) {
    let answer = await pick(w, "Does this creature require sleep?", [["Requires sleep", "yes"], ["Does not require sleep", "no"]]);
    if (!answer) return true;
    if (answer === "no") p.seconds = 0;
}

export {prepareWatch};

async function prepareUse(context) {
    return stageItemUse(context, prepareWatch);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyPreparedEffect(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonPotionOfWatchfulRest",
    name: "Potion of Watchful Rest",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
