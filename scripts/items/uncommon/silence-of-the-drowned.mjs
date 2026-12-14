import {itemUse, failed, actionType, useRange, saveData, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {state, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {grantAction, grantedActivity} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function extendedBenefitsSilence(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    let parent = await effect(actor, item, item.name, 600, {flags: {uncommonKind: "silence"}});

    if (parent)
        await grantAction(
            actor,
            item,
            parent,
            "Spit Ink",
            {type: "save", ...actionType("bonus"), ...useRange(30), save: saveData("dex", 13)},
            "mmmUseSilence"
        );
}

async function applyInk(w) {
    for (let t of failed(w))
        await effect(t.actor, w.item, "Blinded by Ink", 6, {statuses: ["blinded"], expires: ["turnStartSource"]});
    for (let t of w.saves ?? [])
        await effect(t.actor, w.item, "Immune to Ink · " + w.actor.name, 86400, {
            flags: {inkSource: w.actor.uuid}
        });
}

registerItemMacros({
    identifier: "mmmUncommonSilenceOfTheDrowned",
    name: "Silence of the Drowned",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsSilence})
    }
});

function checkInk(w) {
    if (w.targets.size !== 1 || w.targets.first().actor.effects.some(e => !e.disabled && state(e).inkSource === w.actor.uuid))
        return warn("Choose one creature without immunity to this ink.");
}

registerItemMacros({
    identifier: "mmmUseSilence",
    name: "Spit Ink",
    midi: {item: grantedActivity({check: checkInk, finish: applyInk})}
});
