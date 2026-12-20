import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

let utils = () => chrisPremades.utils;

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

async function prepareUse(context) {
    return stageItemUse(context);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    let parent = await applyPreparedEffect(workflow, use);
    if (!parent) return;
    await grantClaws(use.actor, workflow.item, parent, [{activity: workflow.item.flags["motos-meticulous-machinations"].clawActivity}]);
}

registerItemMacros({
    identifier: "mmmCommonShepherdsBane",
    name: "Shepherd's Bane",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});
