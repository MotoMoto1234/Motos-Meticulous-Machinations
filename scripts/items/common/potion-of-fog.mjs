import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {applyPreparedEffect, mark, update} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {placeZone, removeZone} from "./shared/potion-zones.mjs?mmm=4f20b322f76d35425579";
import {attachGrantedItem, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

async function moveFog({trigger}) {
    let fog = mark(trigger.entity);
    if (!fog.template || fog.stationary) return;
    let template = await fromUuid(fog.template);
    if (!template || template.parent !== trigger.token.document.parent) return;
    let {x, y} = trigger.token.center;
    if (template.x !== x || template.y !== y) await update(template, {x, y});
}

async function prepareUse(context) {
    return stageItemUse(context);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    let parent = await applyPreparedEffect(workflow, use, [
        {type: "effect", macros: ["mmmCommonPotionOfFog"]},
        {type: "movement", macros: ["mmmCommonPotionOfFog"]}
    ]);
    if (!parent) return;
    await placeZone(workflow, parent, "fog");
    await attachGrantedItem(use.actor, foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].grantedAction), parent);
}

registerItemMacros({
    identifier: "mmmCommonPotionOfFog",
    effect: [{pass: "deleted", priority: 50, macro: removeZone}],
    name: "Potion of Fog",
    movement: [{pass: "moved", priority: 50, macro: moveFog}],
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

async function expel({workflow}) {
    let parent = await fromUuid(workflow.item.flags["motos-meticulous-machinations"].grantEffect);
    if (!workflow.aborted && parent?.active) await parent.setFlag("motos-meticulous-machinations", "commonEffect.stationary", true);
}

registerItemMacros({
    identifier: "mmmPotionOfFogAction",
    name: "Potion of Fog",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "rollFinished", priority: 50, macro: expel}
    ]}
});
