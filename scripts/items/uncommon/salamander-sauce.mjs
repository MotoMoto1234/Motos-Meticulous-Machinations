import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {strikeDamage, applyStrikeType} from "../../lib/utilities/damage.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function onStrikedamage({workflow, trigger}) {
    await strikeDamage(workflow, trigger.entity, applyStrikeType);
}

registerItemMacros({
    identifier: "mmmUncommonSalamanderSauce",
    name: "Salamander Sauce",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({
    identifier: "mmmUncommonSalamanderSauceSalamanderSauceEffect",
    name: "Salamander Sauce",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onStrikedamage}
        ]
    }
});
