import {registerItemMacros} from "../../shared/register-item-macros.mjs";

export async function validateRejuvenatingDraftRecipient(workflow) {
    if (!["draftDrinkSelf01", "draftFeedOther01"].includes(workflow.activity?.id)) return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient || !["character", "npc"].includes(recipient.type)) {
        ui.notifications.warn("Choose exactly one character or NPC to receive the draft.");
        return true;
    }
    if (workflow.activity.id === "draftFeedOther01" && recipient.uuid === workflow.actor.uuid) {
        ui.notifications.warn("Feed To Other requires a creature other than yourself.");
        return true;
    }
}

export async function restoreSpentHitDice(workflow, genericUtils, DialogApp) {
    if (workflow.aborted || !["draftDrinkSelf01", "draftFeedOther01"].includes(workflow.activity?.id)) return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient || !["character", "npc"].includes(recipient.type)) return;
    let formula = {uncommon: "1d3 + 1", rare: "1d4 + 3", veryRare: "1d6 + 4"}[workflow.item.system.rarity];
    let legendary = workflow.item.system.rarity === "legendary";
    if (!formula && !legendary) return;

    let recoveryRoll = formula ? await new Roll(formula).evaluate() : undefined;
    let recovery = {};
    let actorUpdates = {};
    let restored;
    if (recipient.type === "character") {
        recipient.system.attributes.hd.createHitDiceUpdates(
            {maxHitDice: recoveryRoll?.total, fraction: 1, largest: true},
            recovery
        );
        if (recovery.updateItems?.length)
            await genericUtils.updateEmbeddedDocuments(recipient, "Item", recovery.updateItems);
        restored = recovery.deltas?.hitDice ?? 0;
    } else {
        let spent = recipient.system.attributes.hd.spent;
        restored = Math.min(spent, recoveryRoll?.total ?? spent);
        if (restored) actorUpdates["system.attributes.hd.spent"] = spent - restored;
    }

    let ageSummary = "";
    if (legendary) {
        let ageRoll = await new Roll("1d4").evaluate();
        await ageRoll.toMessage({
            speaker: ChatMessage.implementation.getSpeaker({actor: recipient}),
            flavor: "Rejuvenating Draft: years of age reduction (minimum age 1)."
        });
        let recordedAge = String(recipient.system.details?.age ?? "").trim();
        let age = /^\d+(?:\.\d+)?$/.test(recordedAge) ? Number(recordedAge) : undefined;
        if (age === undefined || age < 1) {
            let response = await DialogApp.dialog(
                "Rejuvenating Draft: Current Age",
                "Enter the recipient's current age in years. Cancel to apply the rolled age reduction manually.",
                [["number", [{label: "Current age (years)", name: "age", options: {min: 1}}]]],
                "okCancel"
            );
            if (response?.buttons && Number.isFinite(Number(response.age)) && Number(response.age) >= 1)
                age = Number(response.age);
        }
        if (Number.isFinite(age) && age >= 1 && Object.hasOwn(recipient.system.details ?? {}, "age")) {
            let newAge = Math.max(1, age - ageRoll.total);
            actorUpdates["system.details.age"] = String(newAge);
            ageSummary = " Age: " + age + " → " + newAge + " years.";
        } else {
            ageSummary = " Reduce age by " + ageRoll.total + " years manually, to a minimum of 1 year old.";
        }
    }

    if (Object.keys(actorUpdates).length) await genericUtils.update(recipient, actorUpdates);
    let summary = "Rejuvenating Draft: restored " + restored + " spent Hit Dice." + ageSummary;
    if (recoveryRoll) {
        await recoveryRoll.toMessage({
            speaker: ChatMessage.implementation.getSpeaker({actor: recipient}),
            flavor: summary
        });
    } else {
        await ChatMessage.implementation.create({
            speaker: ChatMessage.implementation.getSpeaker({actor: recipient}),
            content: "<p>" + summary + "</p>"
        });
    }
}

async function onValidateRejuvenatingDraftRecipient({workflow}) {
    return await validateRejuvenatingDraftRecipient(workflow);
}

async function onRestoreSpentHitDice({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    let {DialogApp} = chrisPremades;
    return await restoreSpentHitDice(workflow, genericUtils, DialogApp);
}

registerItemMacros({
    identifier: "mmmUncommonRejuvenatingDraft",
    name: "Rejuvenating Draft",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: onValidateRejuvenatingDraftRecipient},
            {pass: "rollFinished", priority: 50, macro: onRestoreSpentHitDice}
        ]
    }
});
