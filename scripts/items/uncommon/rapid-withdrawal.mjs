import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {actionType, effect, makeFeature, utils, warn} from "../../uncommon-consumables.mjs";

async function extendedBenefitsWithdraw(w, p) {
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

export {extendedBenefitsWithdraw};

export async function useWithdrawGrant(w) {
    let actor = w.actor;

    if (!w.token || MidiQOL.hasUsedReaction(actor)) return warn("Use an available reaction from a placed token.");
    let point = await utils().crosshairUtils.aimCrosshair({
        token: w.token,
        maxRange: 15,
        crosshairsConfig: {label: w.item.name, size: w.token.document.width}
    });
    if (!point?.valid || point.cancelled) return;
    let pos = {x: point.x - w.token.w / 2, y: point.y - w.token.h / 2};
    if (
        canvas.tokens.placeables.some(
            (t) =>
                t !== w.token &&
                pos.x < t.x + t.w &&
                pos.x + w.token.w > t.x &&
                pos.y < t.y + t.h &&
                pos.y + w.token.h > t.y
        )
    )
        return warn("Choose an unoccupied destination.");
    await w.token.document.update({x: pos.x, y: pos.y}, {teleport: true});
    await MidiQOL.setReactionUsed(actor);
}

export let withdrawActivities = {rollFinished: extendedBenefitsWithdraw};

registerItemMacros({
    identifier: "mmmUncommonRapidWithdrawal",
    name: "Rapid Withdrawal",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
