import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, labels, pick} from "../shared/consumable-activity.mjs";

async function prepareMerriment(w, p) {
    let options = labels(CONFIG.DND5E.skills);
    let key = await pick(w, "Choose your expert skill.", options);
    let selected = options.find(([, skill]) => key === skill);
    if (!selected) return true;
    p.changes.push(change("system.skills." + key + ".value", 2, 4));
    p.flags.expert = key;
    p.label = selected[0] + " expertise";
}

export {prepareMerriment};

export function registerMerrimentAbilityCheck(marker, mark) {
    Hooks.on("dnd5e.preRollAbilityCheck", (config) => {
        let e = marker(config.subject, "merriment");
        if (e && config.skill !== mark(e).expert)
            for (let r of config.rolls ?? []) (r.options ??= {}).disadvantage = true;
    });
}

export function registerMerrimentSkillRoll(marker, mark) {
    Hooks.on("dnd5e.preRollSkill", (config) => {
        let e = marker(config.subject, "merriment");
        if (e && config.skill !== mark(e).expert)
            for (let r of config.rolls ?? []) (r.options ??= {}).disadvantage = true;
    });
}

export let merrimentActivities = {preItemRoll: prepareMerriment};

registerItemMacros({
    identifier: "mmmCommonMerriment",
    name: "Merriment",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
