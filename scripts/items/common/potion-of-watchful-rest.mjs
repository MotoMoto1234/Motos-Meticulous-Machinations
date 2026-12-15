import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

import {pick} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";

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
