import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=e2c636f045d744196ea5";
import {itemUse} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {riderSave, confirmed, recordProtection, realDamage} from "../../lib/utilities/damage.mjs?mmm=e2c636f045d744196ea5";
import {state, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

let rechargeAtAirNodeId = "2643bffe2b8a8977";

let plans = new WeakMap();

async function extendedBenefitsStorm(w, p) {
    let {item, id} = p,
        f = state(item);

    if (id === rechargeAtAirNodeId) await item.setFlag(mod, "stormSpent", false);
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
        state(p.item).stormSpent ||
        w.aborted ||
        !w.activity.hasAttack ||
        !confirmed(w).size ||
        !w.damageRolls?.length ||
        p.stormRows
    )
        return;
    p.stormRows = new Map();
    await chrisPremades.utils.workflowUtils.bonusDamage(w, "3d4", {damageType: "thunder"});
}

function stormDamage(w, row) {
    let p = plans.get(w);
    if (!p?.stormRows || !row?.wasHit || row.damageSelector !== "combinedDamage") return;
    recordProtection(row, [...confirmed(w)].find((t) => t.document.uuid === row.targetUuid)?.actor);
    p.stormRows.set(row.targetUuid, row);
}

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
            ...itemUse({plans, rollFinished: extendedBenefitsStorm}),
            {pass: "damageRollComplete", priority: 50, macro: onStormroll, activities: ["mmmThrowBoomerang"]},
            {pass: "applyDamage", priority: 50, macro: onStormdamage, activities: ["mmmThrowBoomerang"]}
        ]
    }
});

registerMedkitRule("stormBoomerang", ["stormSpent"]);
