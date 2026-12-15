import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";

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
