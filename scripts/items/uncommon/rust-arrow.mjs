import {selectDocument} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {state, update} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";

async function applyRustHit(w, ammo, t, actor) {
    let candidates = actor.items.filter(
        (i) =>
            i.system.equipped &&
            !i.system.properties?.has("mgc") &&
            (i.type === "weapon" || ["light", "medium", "heavy", "shield"].includes(i.system.type?.value))
    );
    let gear = await selectDocument(w.actor, ammo, "Choose nonmagical metal equipment to corrode.", candidates);
    if (!gear) return;
    let total = (state(gear).corrosion ?? 0) + 1;
    let patch = {["flags." + mod + ".corrosion"]: total};
    if (gear.type === "weapon") {
        let sourceBonus = gear._source.system.damage.base.bonus || "0";
        let storedBonus = state(gear).baseDamageBonus;
        patch["system.damage.base.bonus"] = "(" + (storedBonus || sourceBonus) + ") - " + total;
        patch["flags." + mod + ".baseDamageBonus"] = storedBonus ?? sourceBonus;
    } else patch["system.armor.value"] = Math.max(0, gear.system.armor.value - 1);
    await update(gear, patch);
    if (
        gear.type === "weapon"
            ? total >= 5
            : gear.system.armor.value <= (gear.system.type.value === "shield" ? 0 : 10)
    )
        ui.notifications.warn(gear.name + " has been destroyed by corrosion. Remove it from the sheet.");
}

export let rustAmmunition = {ranged: true, postRollFinished: applyRustHit};
