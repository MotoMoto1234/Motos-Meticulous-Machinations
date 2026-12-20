import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

function exertionUserLevel(wrapped, user) {
    let level = wrapped(user);
    let state = this.flags?.["chris-premades"]?.exertion;
    if (!state?.recipientUuid || this.actorId || this.tokenId) return level;
    let combat = this.combat;
    if (!combat?.isActive || !combat.started || combat.round !== state.round || combat.combatant !== this) return level;
    let recipient = combat.combatants.find(entry => entry.actor?.uuid === state.recipientUuid);
    let owner = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
    return recipient?.actor.getUserLevel(user) === owner ? owner : level;
}

Hooks.once("ready", function registerExertionOwnership() {
    libWrapper.register("motos-meticulous-machinations", "CONFIG.Combatant.documentClass.prototype.getUserLevel",
        exertionUserLevel, "WRAPPER");
});

export async function validateExertion(workflow, socketUtils) {
    if (!["utilityPotOfExeI", "feedExertion0001"].includes(workflow.activity?.id)) return;
    let recipient = workflow.targets.first();
    let combat = game.combat;
    let problem;
    if (workflow.targets.size !== 1 || !recipient?.actor) {
        problem = "Choose exactly one creature to receive the potion.";
    } else if (workflow.activity.id === "feedExertion0001" && recipient.actor.uuid === workflow.actor.uuid) {
        problem = "Feed To Other requires a creature other than yourself.";
    } else if (
        !combat?.started ||
        !combat.isActive ||
        !combat.combatants.some(
            (entry) => entry.tokenId === recipient.id && entry.sceneId === recipient.document.parent.id
        )
    ) {
        problem = "The recipient must be in the active, started combat.";
    } else if (combat.combatant?.initiative == null || combat.combatant.initiative <= 1) {
        problem = "Initiative count 1 must still be ahead in this round.";
    } else if (!game.users.get(socketUtils.gmID())?.active) {
        problem = "An active CPR GM is required to manage the extra-action reminder.";
    }
    if (problem) {
        ui.notifications.warn(problem);
        return true;
    }
}

export async function createExertionReminder(workflow, effectUtils, genericUtils) {
    if (workflow.aborted || !["utilityPotOfExeI", "feedExertion0001"].includes(workflow.activity?.id)) return;
    let recipient = workflow.targets.first();
    let combat = game.combat;
    if (workflow.targets.size !== 1 || !recipient?.actor || !combat?.started || !combat.isActive) return;
    if (combat.combatant?.initiative == null || combat.combatant.initiative <= 1) return;

    let reminderId = foundry.utils.randomID();
    let effect = await effectUtils.createEffect(
        recipient.actor,
        {
            name: "Potion of Exertion: extra action at initiative 1",
            img: workflow.item.img,
            origin: workflow.item.uuid,
            flags: {
                "chris-premades": {
                    exertion: {combatUuid: combat.uuid, reminderId, round: combat.round},
                    macros: {combat: ["mmmExertionReminder"]}
                }
            }
        },
        {identifier: "potionOfExertion", animate: false}
    );

    try {
        await genericUtils.createEmbeddedDocuments(
            combat,
            "Combatant",
            [
                {
                    _id: reminderId,
                    name: recipient.name + " — Exertion: ONE ACTION",
                    img: workflow.item.img,
                    initiative: 1,
                    actorId: null,
                    tokenId: null,
                    sceneId: null,
                    flags: {
                        "chris-premades": {exertion: {recipientUuid: recipient.actor.uuid, round: combat.round}}
                    }
                }
            ],
            {keepId: true}
        );
    } catch (error) {
        await genericUtils.remove(effect);
        throw error;
    }

    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({token: recipient}),
        content:
            "<p>Potion of Exertion: take one additional action at initiative count 1 this round. The tracker entry is a reminder only; it grants no extra movement, bonus action, reaction, or turn-start/end effects.</p>"
    });
}

async function onValidateExertion({workflow}) {
    let {socketUtils} = chrisPremades.utils;
    return await validateExertion(workflow, socketUtils);
}

async function onCreateExertionReminder({workflow}) {
    let {effectUtils, genericUtils} = chrisPremades.utils;
    return await createExertionReminder(workflow, effectUtils, genericUtils);
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfExertion",
    name: "Potion of Exertion",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: onValidateExertion},
            {pass: "rollFinished", priority: 50, macro: onCreateExertionReminder}
        ]
    }
});

async function clearExertion({trigger}, checkTurn = false) {
    let effect = trigger.entity;
    if (!effect.parent.effects.has(effect.id)) return;
    let state = effect.flags["chris-premades"].exertion;
    let combat = await fromUuid(state.combatUuid);
    let reminder = combat?.combatants.get(state.reminderId);
    if (reminder && checkTurn && combat.round === state.round && combat.previous.combatantId !== state.reminderId &&
        !(combat.combatant?.initiative != null && combat.combatant.initiative < 1)) return;
    let {genericUtils} = chrisPremades.utils;
    if (reminder) await genericUtils.deleteEmbeddedDocuments(combat, "Combatant", [reminder.id]);
    await genericUtils.remove(effect);
}

registerItemMacros({
    identifier: "mmmExertionReminder",
    name: "Potion of Exertion",
    combat: [
        {pass: "everyTurn", priority: 100, macro: context => clearExertion(context, true)},
        {pass: "combatEnd", priority: 100, macro: clearExertion}
    ]
});
