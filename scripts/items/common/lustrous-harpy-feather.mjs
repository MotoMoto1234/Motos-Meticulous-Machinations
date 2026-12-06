import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function preparePersuasion(w, p) {
    let {actor} = p;

    let result = await actor.rollSkill({skill: "per", rolls: [{options: {advantage: true}}]});
    if (!result?.length) return true;
}

export {preparePersuasion};

export let persuasionActivities = {preItemRoll: preparePersuasion};

registerItemMacros({
    identifier: "mmmCommonLustrousHarpyFeather",
    name: "Lustrous Harpy Feather",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
