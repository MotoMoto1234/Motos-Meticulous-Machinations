import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    confirmed,
    effect,
    mod,
    plans,
    realDamage,
    recordProtection,
    riderSave,
    state,
    utils
} from "../../uncommon-consumables.mjs";

async function extendedBenefitsStorm(w, p) {
    let {item, name} = p,
        f = state(item);

    if (name.startsWith("Recharge")) await item.setFlag(mod, "stormSpent", false);
    else if (!f.stormSpent && w.activity.hasAttack) {
        let hits = [...confirmed(w)].filter((t) => t.actor);
        if (hits.some((t) => realDamage(p.stormRows?.get(t.document.uuid), "thunder")))
            await item.setFlag(mod, "stormSpent", true);
        for (let t of hits) {
            let total = await riderSave(w, item, t.actor, "con", 10);
            if (Number.isFinite(total) && total < 10)
                await effect(t.actor, item, "Storm Boomerang Stun", 6, {
                    statuses: ["stunned"],
                    expires: ["turnEnd"]
                });
        }
    }
}

async function stormRoll(w) {
    let p = plans.get(w);
    if (
        !p ||
        p.r.special !== "storm" ||
        state(p.item).stormSpent ||
        w.aborted ||
        !w.activity.hasAttack ||
        !confirmed(w).size ||
        !w.damageRolls?.length ||
        p.stormRows
    )
        return;
    p.stormRows = new Map();
    await utils().workflowUtils.bonusDamage(w, "3d4", {damageType: "thunder"});
}

function stormDamage(w, row) {
    let p = plans.get(w);
    if (!p?.stormRows || !row?.wasHit || row.damageSelector !== "combinedDamage") return;
    recordProtection(row, [...confirmed(w)].find((t) => t.document.uuid === row.targetUuid)?.actor);
    p.stormRows.set(row.targetUuid, row);
}

export {extendedBenefitsStorm, stormDamage, stormRoll};

export let stormActivities = {rollFinished: extendedBenefitsStorm};

async function onStormroll({workflow}) {
    return await stormRoll(workflow);
}

async function onStormdamage({workflow, ditem}) {
    await stormDamage(workflow, ditem);
}

registerItemMacros({
    identifier: "mmmUncommonStormBoomerang",
    name: "Storm Boomerang",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger},
            {pass: "damageRollComplete", priority: 50, macro: onStormroll, activities: ["mmmThrowBoomerang"]},
            {pass: "applyDamage", priority: 50, macro: onStormdamage, activities: ["mmmThrowBoomerang"]}
        ]
    }
});
