import {aimInScene, sceneFeet} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {itemUse, actionType, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {makeFeature, grantedAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function extendedBenefitsWithdraw(w, p) {
    let activity = {
        ...actionType("reaction"),
        useConditionText: "reaction === \"isDamaged\" && !!targetUuid && workflow?.token?.document.disposition * fromUuidSync(targetUuid)?.disposition === -1"
    };
    await makeFeature(p.target ?? w.actor, p.item, 60, "Teleport after Hostile Damage", "withdraw", activity, "mmmGrantWithdraw");
}

async function useWithdrawGrant(w) {
    let actor = w.actor;

    if (!w.token || MidiQOL.hasUsedReaction(actor)) return warn("Use an available reaction from a placed token.");
    let point = await aimInScene({
        token: w.token,
        maxRange: sceneFeet(w.token.document.parent, 15),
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

registerItemMacros({
    identifier: "mmmUncommonRapidWithdrawal",
    name: "Rapid Withdrawal",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsWithdraw})
    }
});

registerItemMacros({
    identifier: "mmmGrantWithdraw",
    name: "Teleport after Hostile Damage",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useWithdrawGrant)}]}
});
