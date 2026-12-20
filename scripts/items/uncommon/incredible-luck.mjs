import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

export async function incredibleLuck(workflow, actorUtils, genericUtils, effectUtils) {
    if (
        workflow.aborted ||
        !["utilityIncreLuck", "feedIncreLuck001"].includes(workflow.activity?.id) ||
        !workflow.actor
    )
        return;

    let recipient = workflow.targets.first()?.actor;
    if (
        !recipient ||
        (workflow.activity.id === "feedIncreLuck001" &&
            (workflow.targets.size !== 1 || recipient.uuid === workflow.actor.uuid))
    ) {
        ui.notifications.warn("Feed To Other requires exactly one target other than yourself.");
        return;
    }

    let usesRoll = await new Roll("1d4").evaluate();
    let identifier = "incredibleLuck";
    let previousEffects = actorUtils
        .getEffects(recipient)
        .filter((effect) => effect.flags["chris-premades"]?.info?.identifier === identifier);

    let effectData = {
        name: workflow.item.name + " (" + usesRoll.total + " remaining)",
        img: workflow.item.img,
        origin: workflow.item.uuid,
        changes: ["check.all", "skill.all", "tool.all", "save.all", "deathSave", "attack.all"].map((key) => ({
            key: "flags.midi-qol.advantage." + key,
            mode: CONST.ACTIVE_EFFECT_MODES.CUSTOM,
            value: "1",
            priority: 20
        })),
        flags: {
            "chris-premades": {
                incredibleLuck: {remaining: usesRoll.total, label: workflow.item.name},
                macros: {check: [optimism], skill: [optimism], toolCheck: [optimism], save: [optimism],
                    midi: {actor: [optimism]}, d20: [optimism]}
            }
        }
    };

    for (let effect of previousEffects) await genericUtils.remove(effect);
    await effectUtils.createEffect(recipient, effectData, {identifier});
    await usesRoll.toMessage({
        speaker: ChatMessage.implementation.getSpeaker({actor: recipient}),
        flavor:
            "Optimism: advantage on the next " +
            usesRoll.total +
            " ability checks, attack rolls, or saving throws."
    });
}

export async function validateIncredibleLuckRecipient(workflow) {
    if (workflow.activity?.id !== "feedIncreLuck001") return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient || recipient.uuid === workflow.actor.uuid) {
        ui.notifications.warn("Feed To Other requires exactly one target other than yourself.");
        return true;
    }
}

async function onIncredibleLuck({workflow}) {
    let {actorUtils, effectUtils, genericUtils} = chrisPremades.utils;
    return await incredibleLuck(workflow, actorUtils, genericUtils, effectUtils);
}

async function onValidateIncredibleLuckRecipient({workflow}) {
    return await validateIncredibleLuckRecipient(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonIncredibleLuck",
    name: "Incredible Luck",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onIncredibleLuck},
            {pass: "preItemRoll", priority: 0, macro: onValidateIncredibleLuckRecipient}
        ]
    }
});

let optimism = "mmmIncredibleLuckBenefit";

async function spendOptimism(trigger, completedRoll) {
    let {genericUtils} = chrisPremades.utils;
    if (!trigger.entity.active || !trigger.entity.parent.effects.has(trigger.entity.id)) return;
    if (!completedRoll?.evaluated) return;
    let spentBy = completedRoll.options.incredibleLuckSpentBy ??= [];
    if (spentBy.includes(trigger.entity.uuid)) return;
    spentBy.push(trigger.entity.uuid);
    let remaining = Number(trigger.entity.flags["chris-premades"].incredibleLuck.remaining) - 1;
    if (remaining <= 0) {
        await genericUtils.remove(trigger.entity);
    } else {
        await genericUtils.update(trigger.entity, {
            "flags.chris-premades.incredibleLuck.remaining": remaining,
            name: trigger.entity.flags["chris-premades"].incredibleLuck.label + " (" + remaining + " remaining)"
        });
    }
}

let afterRoll = {pass: "post", priority: 100, macro: ({trigger}) => spendOptimism(trigger, trigger.roll)};
registerItemMacros({
    identifier: optimism, name: "Incredible Luck",
    check: [afterRoll], skill: [afterRoll], toolCheck: [afterRoll], save: [afterRoll],
    midi: {actor: [{pass: "postAttackRoll", priority: 100, macro: ({trigger, workflow}) => spendOptimism(trigger, workflow.attackRoll)}]},
    d20: [{pass: "postEvaluation", priority: 100, macro: ({trigger}) => {
        if (trigger.roll.options.flavor === game.i18n.localize("DND5E.Initiative")) return spendOptimism(trigger, trigger.roll);
    }}]
});
