import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

import {change} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {labels, pick} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";

async function prepareArmorProf(w, p) {
    let options = labels(CONFIG.DND5E.armorProficiencies).filter(([, key]) => key !== "shl");
    let key = await pick(w, "Choose armor proficiency.", options);
    if (!options.some(([, armor]) => key === armor)) return true;
    p.changes.push(change("system.traits.armorProf.value", key, 2));
}

export {prepareArmorProf};

async function prepareUse(context) {
    return stageItemUse(context, prepareArmorProf);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyPreparedEffect(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonSpiritOfSalyri",
    name: "Spirit of Salyri",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
