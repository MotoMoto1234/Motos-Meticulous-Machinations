import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {strikeDamage, unarmed} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function applyPugilism(w) {
    if (!unarmed(w)) return;
    await chrisPremades.utils.workflowUtils.bonusDamage(w, "1d6", {damageType: "force"});
}

async function onStrikedamage({workflow, trigger}) {
    await strikeDamage(workflow, trigger.entity, applyPugilism);
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfPugilism",
    name: "Potion of Pugilism",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({
    identifier: "mmmUncommonPotionOfPugilismPotionOfPugilismEffect",
    name: "Potion of Pugilism",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onStrikedamage}
        ]
    }
});
