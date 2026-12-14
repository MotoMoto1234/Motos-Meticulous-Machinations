import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {strikeDamage, applyStrikeType} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function onStrikedamage({workflow, trigger}) {
    await strikeDamage(workflow, trigger.entity, applyStrikeType);
}

registerItemMacros({
    identifier: "mmmUncommonLastRitesRum",
    name: "Last Rites Rum",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({
    identifier: "mmmUncommonLastRitesRumLastRitesRumEffect",
    name: "Last Rites Rum",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onStrikedamage}
        ]
    }
});
