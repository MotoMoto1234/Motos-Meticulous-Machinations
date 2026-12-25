import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

async function agilePredator({trigger, workflow}) {
    let {combatUtils, workflowUtils} = chrisPremades.utils;
    if (workflow.aborted || !workflow.attackRoll || !workflow.targets.has(trigger.token)) return;
    if (!combatUtils.combatStarted() || !combatUtils.isOwnTurn(trigger.token)) return;
    if (workflow.token?.document.uuid === trigger.token.document.uuid) return;
    let rollNumber = workflow.attackRollCount ?? 0;
    if (workflow.mmmAgilePredatorRoll === rollNumber) return;

    if (workflow.targets.size === 1) {
        await workflowUtils.bonusAttack(workflow, "-10[Agile Predator]");
    } else {
        let actor = trigger.token.actor;
        let descriptors = foundry.utils.deepClone(workflow.targetDescriptors ?? []);
        let target = descriptors.find(entry => entry.uuid === actor.uuid);
        if (!target) {
            target = {uuid: actor.uuid, name: trigger.token.name, img: actor.img};
            descriptors.push(target);
        }
        target.ac = Number(target.ac ?? actor.system.attributes.ac.value) + 10;
        workflow.targetDescriptors = descriptors;
    }
    workflow.mmmAgilePredatorRoll = rollNumber;
}

registerItemMacros({
    identifier: "mmmAgilePredator", name: "Agile Predator", version: "1.0",
    midi: {actor: [{pass: "targetPostAttackRoll", priority: 5, macro: agilePredator}]}
});
