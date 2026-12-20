import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=c2c558221e75cd487e16";
import {attachGrantedItem, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {change} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {dice, utility} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

async function applyTreat(w, p) {
    let {actor} = p;
    let n = await dice(w, "1d20");
    p.label = treats[n - 1];
    if (n === 1) {
        let [save] = (await actor.rollSavingThrow({ability: "con", target: 13})) ?? [];
        if (!save || save.total >= 13) return true;
        p.expires = ["turnEnd"];
        p.seconds = 6;
    }
    if (n === 10) p.changes.push(change("ATL.light.bright", 10, 4), change("ATL.light.dim", 20, 4));
    if (n === 17) {
        p.flags.singing = true;
        p.singingAction = {
            rule: {name: "Perform by Singing", skill: "prf", singing: true, normal: true},
            activity: utility("SingingSugarbomb", "Perform by Singing")
        };
    }
    if (n === 19)
        p.changes.push(
            change("system.attributes.senses.darkvision", (actor.system.attributes.senses.darkvision ?? 0) + 30, 4)
        );
}

let treats = [
    "Retch on your next turn",
    "Illusory skull",
    "Ash and blood flavors",
    "Hollow eyes",
    "Shifting ear colors",
    "Hair falls out and regrows",
    "Maniacal laughter",
    "Serpent pupils",
    "Phantom fly",
    "Orange skin and glowing eyes",
    "Confetti and laughter",
    "Tiny bat wings",
    "Sense nearest pumpkin within 1 mile",
    "Friendly corvids",
    "Friendly wizard hat",
    "Neutralize alcohol",
    "Golden singing voice",
    "Nostalgic flavors",
    "Darkvision",
    "Sense possession and see invisible creatures"
];

export {applyTreat};

async function prepareUse(context) {
    if (await checkStock(context)) return true;
    return stageItemUse(context);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    if (await applyTreat(workflow, use)) return;
    let parent = await applyPreparedEffect(workflow, use);
    if (!parent) return;
    if (use.singingAction) {
        let activity = use.singingAction.activity;
        await attachGrantedItem(use.actor, {name: activity.name, img: workflow.item.img, type: "feat",
            system: {activities: {[activity._id]: activity}}, flags: {"chris-premades": {macros: {midi: {item: ["mmmSugarbombSinging"]}}}}}, parent);
    }
}

registerItemMacros({
    identifier: "mmmCommonToteOfTrickyTreatSugarbombs",
    name: "Tote of Tricky Treat Sugarbombs",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

registerItemMacros({identifier: "mmmSugarbombLight", name: "Tote of Tricky Treat Sugarbombs",
    effect: [{pass: "created", priority: 50, macro: startPotionLight}, {pass: "deleted", priority: 50, macro: endPotionLight}]});

async function sing(context) {
    if (await checkGrantedAction(context)) return true;
    let {actor} = context.workflow;
    let proficiency = actor.system.skills.prf;
    let extra = Math.max(0, (proficiency.value >= 1 ? 2 : 1) * actor.system.attributes.prof - proficiency.prof.flat);
    await actor.rollSkill({skill: "prf", ability: "cha", rolls: [{parts: [String(extra)]}]});
    return true;
}

registerItemMacros({
    identifier: "mmmSugarbombSinging",
    name: "Tote of Tricky Treat Sugarbombs",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: sing}
    ]}
});
