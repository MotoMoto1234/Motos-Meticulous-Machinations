import {claim} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";

let mastery;

function selected(workflow) {
    return !workflow.aborted && workflow.attackRoll && workflow.item?.type === "weapon" &&
        (workflow.attackRoll.options.mastery ?? workflow.item.system.mastery) === "brutal" &&
        workflow.actor && chrisPremades.utils.workflowUtils.isAttackType(workflow, "weaponAttack");
}

async function expandCriticalRange(workflow) {
    if (!selected(workflow)) return;
    let roll = workflow.attackRoll;
    if (roll.options.mmmBrutalCritical !== undefined) return;
    let original = Number(roll.options.criticalSuccess ?? workflow.activity.criticalThreshold);
    if (!Number.isFinite(original) || original <= 2) return;
    let threshold = Math.min(20, original) - 1;
    roll.options.mmmBrutalCritical = !workflow.isCritical && workflow.diceRoll >= threshold && workflow.diceRoll < original;
    roll.options.criticalSuccess = threshold;
    if (roll.d20) roll.d20.options.criticalSuccess = threshold;
    await workflow.setAttackRoll(roll);
}

async function extraDie(workflow) {
    if (!selected(workflow) || !workflow.isCritical) return;
    if (![...workflow.targets].some(target => ["character", "npc"].includes(target.actor?.type))) return;
    let roll = workflow.damageRolls?.[0];
    let die = roll?.dice.find(term => Number.isInteger(term.faces) && term.faces > 1);
    if (!die || !claim(roll, "mmmBrutalDamage")) return;
    await chrisPremades.utils.workflowUtils.bonusDamage(workflow, `1d${die.faces}`, {
        ignoreCrit: true, damageType: roll.options.type ?? workflow.defaultDamageType
    });
}

export function configureBrutal(enabled) {
    if (Boolean(mastery) === enabled) return;
    let masteries = CONFIG.DND5E.weaponMasteries;
    if (enabled) {
        mastery = {label: game.i18n.localize("MMM.WeaponMastery.brutal")};
        masteries.brutal ??= mastery;
        Hooks.on("midi-qol.preCheckHits", expandCriticalRange);
        Hooks.on("midi-qol.DamageRollComplete", extraDie);
    } else {
        Hooks.off("midi-qol.preCheckHits", expandCriticalRange);
        Hooks.off("midi-qol.DamageRollComplete", extraDie);
        if (masteries.brutal === mastery) delete masteries.brutal;
        mastery = undefined;
    }
}
