import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {actionType, effect, makeFeature, remove} from "../../uncommon-consumables.mjs";

async function extendedBenefitsShifter(w, p) {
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
        let useNative = false;
        let parent = useNative
            ? await effect(actor, item, item.name, duration, {flags: {uncommonKind: mode}})
            : await makeFeature(actor, item, duration, feature, mode, {activity: actionType(activation)});
    }
}

export {extendedBenefitsShifter};

export async function useShifterGrant(w, parent) {
    let actor = w.actor;

    let value = 10 + actor.system.abilities.cha.mod;
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content: "Charisma check: 10 + Charisma modifier = " + value + ". Apply any other check bonuses."
    });
    await remove(parent);
}

export let shifterActivities = {rollFinished: extendedBenefitsShifter};

registerItemMacros({
    identifier: "mmmUncommonShiftersShine",
    name: "Shifter's Shine",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
