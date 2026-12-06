import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {utils} from "../shared/consumable-activity.mjs";

async function grantClaws(actor, item, parent, list) {
    let attack = structuredClone(list[0].activity);
    attack.damage = {includeBase: true, parts: []};
    let weapon = {
        type: "weapon",
        name: item.name + " · Claw Strike",
        img: item.img,
        system: {
            identifier: "shepherds-bane-claws",
            type: {value: "natural"},
            proficient: 1,
            equipped: true,
            damage: {base: {number: 1, denomination: 6, bonus: "", types: ["slashing"]}},
            activities: {[attack._id]: attack}
        }
    };
    await utils().itemUtils.createItems(actor, [weapon], {parentEntity: parent});
    return;
}

export {grantClaws};

registerItemMacros({
    identifier: "mmmCommonShepherdsBane",
    name: "Shepherd's Bane",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
