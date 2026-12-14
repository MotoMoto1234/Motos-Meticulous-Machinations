import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";

async function endMelee({workflow, trigger}) {
    if (workflow.attackRoll && ["msak", "mwak"].includes(workflow.activity.actionType))
        await chrisPremades.utils.genericUtils.remove(trigger.entity);
}

registerItemMacros({
    identifier: "mmmCommonWarriorHoney",
    name: "Warrior Honey",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({identifier: "mmmWarriorHoneyMelee", name: "Warrior Honey · First melee attack",
    midi: {actor: [{pass: "rollFinished", priority: 50, macro: endMelee}]}});
