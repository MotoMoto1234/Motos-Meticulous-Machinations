import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {buttons, promptSession} from "../../../prompts.mjs";
import {data} from "../../shared/monster-meals.mjs";

let magnetiteCurryLegendary = {flesh: "piercing", pick: ["liver", "spice"]};

let magnetiteCurryLegendaryTrigger = "mmmFerrousHit";

export async function ferrousHit(effect, workflow, ditem) {
    if (!workflow.activity?.hasAttack && workflow.activity?.type !== "attack") return;
    if (
        workflow.item.type !== "weapon" ||
        workflow.item.system.properties.has("mgc") ||
        !ditem?.wasHit ||
        !ditem.rawDamageDetail?.some((d) => d.value > 0)
    )
        return;
    let result = await buttons(promptSession(effect.parent), effect.name, "Was the incoming weapon ferrous?", [
        ["Yes", "yes"],
        ["No", "no"]
    ]);
    if (result !== "yes") return;
    let roll = await new Roll(data(effect)?.uncommon ? "1d6" : "1d12").evaluate();
    let raw = foundry.utils.deepClone(ditem.rawDamageDetail);
    let left = roll.total;
    for (let part of raw) {
        if (part.value <= 0 || !CONFIG.DND5E.damageTypes[part.type]) continue;
        let used = Math.min(left, part.value);
        part.value -= used;
        left -= used;
    }
    let sum = (parts) => parts.reduce((n, d) => n + d.value, 0);
    let before = effect.parent.calculateDamage(ditem.rawDamageDetail, ditem.calcDamageOptions);
    let after = effect.parent.calculateDamage(raw, ditem.calcDamageOptions);
    let reduced = Math.max(0, sum(before) - sum(after));
    MidiQOL.modifyDamageBy({damageItem: ditem, value: -reduced, reason: effect.name});
    ditem.rawDamageDetail = raw;
    ditem.totalDamage -= reduced;
    ditem.healingAdjustedTotalDamage -= reduced;
    let lost = Math.max(0, ditem.healingAdjustedTotalDamage);
    ditem.tempDamage = Math.min(ditem.oldTempHP ?? 0, lost);
    ditem.hpDamage = Math.min(ditem.oldHP, lost - ditem.tempDamage);
    ditem.newTempHP = (ditem.oldTempHP ?? 0) - ditem.tempDamage;
    ditem.newHP = ditem.oldHP - ditem.hpDamage;
    await roll.toMessage({flavor: "Magnetite Curry · reduction before resistance"});
}

export {magnetiteCurryLegendary, magnetiteCurryLegendaryTrigger};

registerItemMacros({
    identifier: "mmmLegendaryMagnetiteCurry",
    name: "Magnetite Curry",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmFerrousHit",
    name: "Magnetite Curry",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 50, macro: async ({trigger, workflow, ditem}) => { await ferrousHit(trigger.entity, workflow, ditem); }}
        ]
    }
});
