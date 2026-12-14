import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

import {pick, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

async function prepareKinetic(w, p) {
    let {actor} = p;

    let choices = actor.items.filter((i) => i.type === "weapon" && !i.system.properties.has("mgc"));
    if (!choices.length) return warn("No eligible equipment is on the user's sheet.");
    p.flags.weapon = await pick(
        w,
        "Choose the item to treat.",
        choices.map((i) => [i.name, i.id])
    );
    if (!actor.items.has(p.flags.weapon)) return true;
}

export {prepareKinetic};

let discharged = new WeakSet();
async function discharge({workflow, trigger}) {
    let coating = trigger.entity;
    if (discharged.has(coating) || workflow.aborted || workflow.actor !== coating.parent || !workflow.activity.hasAttack || !workflow.hitTargets.size ||
        workflow.item.id !== coating.flags["motos-meticulous-machinations"]?.commonEffect?.weapon || !workflow.damageRolls?.length) return;
    let base = workflow.damageRolls[0];
    let damage = workflow.item.system.damage;
    if (!workflow.activity.damage.includeBase) return;
    let twoHanded = workflow.item.system.isVersatile && workflow.attackMode === "twoHanded";
    let weapon = twoHanded ? damage.versatile : damage.base;
    let count = weapon.number || damage.base.number;
    let faces = weapon.denomination || (twoHanded && damage.base.steppedDenomination());
    let formula = weapon.custom?.enabled ? weapon.custom.formula : count && faces && count + "d" + faces;
    if (!formula) return;
    let expected = new Roll(formula, workflow.item.getRollData()).dice;
    let total = 0;
    let start = 0;
    for (let die of expected) {
        let index = base.dice.findIndex((term, n) => n >= start && !term.options.criticalBonusDamage && term.faces === die.faces);
        if (index === -1) continue;
        let term = base.dice[index];
        let count = die.number * (base.isCritical ? base.options.critical?.multiplier ?? 2 : 1);
        total += term.results.filter(r => r.active !== false && !r.discarded && !r.rerolled).slice(0, count)
            .reduce((sum, r) => sum + (r.count ?? r.result), 0);
        start = index + 1;
    }
    discharged.add(coating);
    try {
        if (total) {
            let bonus = await new CONFIG.Dice.DamageRoll(String(total), {}, {type: base.options.type, properties: base.options.properties}).evaluate();
            await workflow.setDamageRolls([...workflow.damageRolls, bonus]);
        }
        await chrisPremades.utils.genericUtils.remove(coating);
    } catch (error) {
        discharged.delete(coating);
        throw error;
    }
}

async function prepareUse(context) {
    return stageItemUse(context, prepareKinetic);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyPreparedEffect(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonKineticPop",
    name: "Kinetic Pop",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

registerItemMacros({identifier: "mmmKineticWeaponDamage", name: "Kinetic Pop",
    midi: {actor: [{pass: "damageRollComplete", priority: 50, macro: discharge}]}});
