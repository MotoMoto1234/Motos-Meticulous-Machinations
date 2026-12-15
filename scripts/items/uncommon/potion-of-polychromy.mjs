import {itemUse} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {state, change, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function itemBenefitsPolychromy(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    let parent = await effect(actor, item, item.name, 3600);
    if (parent) await grantAction(actor, item, parent, "Change or Match Colors",
        {activation: {type: "bonus", override: true}}, "mmmGrantCamouflage");
}

async function useCamouflageGrant(w, parent) {
    let actor = w.actor;

    let existing = actor.effects.find((e) => state(e).toggleParent === parent.uuid);
    if (existing) await remove(existing);
    else {
        let changes = [change("flags.midi-qol.advantage.skill.ste", 1, 0)];
        let e = await effect(actor, w.item, w.item.name, null, {changes, flags: {toggleParent: parent.uuid}});
        if (e) await chrisPremades.utils.effectUtils.addDependent(parent, [e]);
    }
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfPolychromy",
    name: "Potion of Polychromy",
    midi: {
        item: itemUse({rollFinished: itemBenefitsPolychromy})
    }
});

registerItemMacros({
    identifier: "mmmGrantCamouflage",
    name: "Change or Match Colors",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useCamouflageGrant)}]}
});
