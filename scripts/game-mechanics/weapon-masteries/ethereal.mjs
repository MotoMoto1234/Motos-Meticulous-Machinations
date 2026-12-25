import {pick} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";

let mastery;

function missed(workflow) {
    return mastery && !workflow.aborted && workflow.attackRoll && workflow.item?.type === "weapon" &&
        (workflow.attackRoll.options.mastery ?? workflow.item.system.mastery) === "ethereal" &&
        !workflow.hitTargets.size && !workflow.hitTargetsEC.size;
}

async function finishAttack(workflow) {
    if (!missed(workflow) || !workflow.token || !workflow.actor) return;
    let target = workflow.targets.first();
    let attack = workflow.attackRoll;
    if (!target?.actor || !claim(attack, "mmmEthereal")) return;
    if (!workflow.isFumble && MidiQOL.configSettings().autoCheckHit === "none") {
        let name = foundry.utils.escapeHTML(target.name);
        let answer = await pick(workflow, `<p>Did the attack hit ${name}?</p>`, [["Hit", "hit"], ["Miss", "miss"]]);
        if (answer !== "miss") return;
    }
    let modifier = target.actor.system.abilities?.cha?.mod;
    if (!Number.isFinite(modifier)) return;
    let damage = Math.max(1, 2 * modifier);
    let roll = await new CONFIG.Dice.DamageRoll(String(damage), {}, {type: "cold"}).evaluate();
    if (workflow.attackRoll !== attack || !missed(workflow) || workflow.targets.first() !== target) return;
    new MidiQOL.DamageOnlyWorkflow(workflow.actor, workflow.token, roll.total, "cold", [target], roll, {
        flavor: "Ethereal Mastery - Cold Damage on Miss",
        itemCardUuid: "new",
        itemData: {name: "Ethereal Mastery", img: workflow.item.img, type: "feat"}
    });
}

export function configureEthereal(enabled) {
    if (Boolean(mastery) === enabled) return;
    let masteries = CONFIG.DND5E.weaponMasteries;
    if (enabled) {
        mastery = {label: game.i18n.localize("MMM.WeaponMastery.ethereal")};
        masteries.ethereal ??= mastery;
        Hooks.on("midi-qol.RollComplete", finishAttack);
    } else {
        Hooks.off("midi-qol.RollComplete", finishAttack);
        if (masteries.ethereal === mastery) delete masteries.ethereal;
        mastery = undefined;
    }
}
