import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function onValidateAnimalAffinityRecipient({workflow}) {
    if (workflow.activity?.id !== "animalAffFeed001") return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient || recipient.uuid === workflow.actor.uuid) {
        ui.notifications.warn("Feed To Other requires exactly one creature other than yourself.");
        return true;
    }
}

registerItemMacros({
    identifier: "mmmCommonAnimalAffinity",
    name: "Animal Affinity",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: onValidateAnimalAffinityRecipient, activities: ["mmmFeedToOther"]}
        ]
    }
});
