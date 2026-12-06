import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    actionType,
    effect,
    failed,
    grantAction,
    makeFeature,
    saveData,
    useRange
} from "../../uncommon-consumables.mjs";

async function extendedBenefitsSilence(w, p) {
    let {item, r} = p,
        actor = p.target ?? w.actor,
        mode = r.special;
    {
        let [duration, feature, activation] = {
            dragonBreath: [60, "Exhale Dragon Breath", "special"],
            silence: [600, "Spit Ink", "bonus"],
            pumpkin: [60, "Illuminate Creatures in Cone", "special"],
            glowskin: [28800, "Intensify or Dim Glow", "bonus"],
            withdraw: [60, "Teleport after Hostile Damage", "reaction"],
            shifter: [3600, "Take 10 on Charisma Check", "special"]
        }[mode];
        let useNative = true;
        let parent = useNative
            ? await effect(actor, item, item.name, duration, {flags: {uncommonKind: mode}})
            : await makeFeature(actor, item, duration, feature, mode, {activity: actionType(activation)});

        if (parent)
            await grantAction(
                actor,
                item,
                parent,
                feature,
                {type: "save", ...actionType("bonus"), ...useRange(30), save: saveData("dex", 13)},
                null,
                mode
            );
    }
}

export {extendedBenefitsSilence};

export async function applyInk(w) {
    for (let t of failed(w))
        await effect(t.actor, w.item, "Blinded by Ink", 6, {statuses: ["blinded"], expires: ["turnStartSource"]});
    for (let t of w.saves ?? [])
        await effect(t.actor, w.item, "Immune to Ink · " + w.actor.name, 86400, {
            flags: {inkSource: w.actor.uuid}
        });
}

export let silenceActivities = {rollFinished: extendedBenefitsSilence};

registerItemMacros({
    identifier: "mmmUncommonSilenceOfTheDrowned",
    name: "Silence of the Drowned",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
