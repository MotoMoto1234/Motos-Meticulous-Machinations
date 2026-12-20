import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";

async function drink({workflow}) {
    let recipient = takeRecipient(workflow);
    if (!recipient) return;
    let source = workflow.targets.first();
    let {tokenUtils, rollUtils, effectUtils} = chrisPremades.utils;
    let enemies = tokenUtils.findNearby(source, sceneFeet(canvas.scene, 10), "enemy", {includeIncapacitated: true});
    let seen = new Set([recipient.uuid]);
    for (let enemy of enemies) {
        if (!enemy.actor || seen.has(enemy.actor.uuid)) continue;
        seen.add(enemy.actor.uuid);
        let rolls = await rollUtils.requestRoll(enemy, "save", "wis", {target: 10});
        let roll = rolls?.[0] ?? rolls;
        if (!Number.isFinite(roll?.total) || roll.total >= 10) continue;
        let data = workflow.item.effects.contents[0].toObject();
        delete data._id;
        data.origin = workflow.item.uuid;
        data.flags[mod] = {maliceSource:recipient.uuid, maliceToken:source.document.uuid};
        await effectUtils.createEffect(enemy.actor, data);
    }
}

function restrict({workflow,trigger}) {
    if (!workflow.activity?.hasAttack) return;
    let {maliceSource,maliceToken} = trigger.entity.flags[mod];
    if (workflow.targets.size && [...workflow.targets].every(token => token.document.uuid === maliceToken || token.actor?.uuid === maliceSource)) return;
    ui.notifications.warn("While affected by Potion of Malice, target the creature that drank it with your attacks.");
    return true;
}

registerItemMacros({identifier:"mmmRarePotionOfMalice",name:"Potion of Malice",midi:{item:[
    {pass:"preItemRoll",priority:50,macro:requireRecipient},{pass:"rollFinished",priority:50,macro:drink}
]}});
registerItemMacros({identifier:"mmmRareMaliceTarget",name:"Malice Spores",midi:{actor:[
    {pass:"preItemRoll",priority:10,macro:restrict}
]}});
