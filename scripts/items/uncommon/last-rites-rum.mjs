import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {strikeDamage, applyStrikeType} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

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
