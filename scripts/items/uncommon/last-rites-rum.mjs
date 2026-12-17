import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {strikeDamage, applyStrikeType} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
