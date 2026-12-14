import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {applyPreparedEffect, mark, change} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

import {labels, pick} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

async function prepareMerriment(w, p) {
    let options = labels(CONFIG.DND5E.skills);
    let key = await pick(w, "Choose your expert skill.", options);
    let selected = options.find(([, skill]) => key === skill);
    if (!selected) return true;
    p.changes.push(change("system.skills." + key + ".value", 2, 4));
    p.flags.expert = key;
    p.label = selected[0] + " expertise";
}

function applyMerriment(config) {
    let effect = config.subject?.effects?.find(entry => !entry.disabled && mark(entry).kind === "merriment");
    if (!effect || config.skill === mark(effect).expert) return;
    for (let roll of config.rolls ?? []) (roll.options ??= {}).disadvantage = true;
}

Hooks.on("dnd5e.preRollAbilityCheck", applyMerriment);
Hooks.on("dnd5e.preRollSkill", applyMerriment);

async function prepareUse(context) {
    return stageItemUse(context, prepareMerriment);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyPreparedEffect(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonMerriment",
    name: "Merriment",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
