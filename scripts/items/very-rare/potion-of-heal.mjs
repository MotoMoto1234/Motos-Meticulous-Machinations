import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function onCheckHealingRecipient({workflow}) {
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient?.system.attributes.hp) {
        ui.notifications.warn("Choose exactly one creature to receive Potion of Heal.");
        return true;
    }
}

async function onRestoreAllHitPoints({workflow}) {
    let {workflowUtils} = chrisPremades.utils;
    if (workflow.aborted) return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient?.system.attributes.hp) {
        workflow.aborted = true;
        ui.notifications.warn("Potion of Heal requires exactly one recipient with Hit Points.");
        return;
    }
    let hp = recipient.system.attributes.hp;
    let missing = Math.max(0, Number(hp.effectiveMax) - Number(hp.value));
    await workflowUtils.replaceDamage(workflow, String(missing), {ignoreCrit: true, damageType: "healing"});
}

registerItemMacros({
    identifier: "mmmVeryRarePotionOfHeal",
    name: "Potion of Heal",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onCheckHealingRecipient},
            {pass: "damageRollComplete", priority: 50, macro: onRestoreAllHitPoints}
        ]
    }
});
