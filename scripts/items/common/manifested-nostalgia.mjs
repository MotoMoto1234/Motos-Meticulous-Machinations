import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

import {change} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";

async function applyChild(w, p) {
    let {actor} = p;
    let sizes = Object.keys(CONFIG.DND5E.actorSizes),
        index = sizes.indexOf(actor.system.traits.size);
    if (index > sizes.indexOf("sm")) p.changes.push(change("system.traits.size", sizes[index - 1]));
}

export {applyChild};

async function prepareUse(context) {
    return stageItemUse(context);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyChild(workflow, use);
    await applyPreparedEffect(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonManifestedNostalgia",
    name: "Manifested Nostalgia",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
