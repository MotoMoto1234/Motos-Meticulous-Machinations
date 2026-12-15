import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {removePoisonParents} from "../uncommon/keoghtoms-ointment.mjs?mmm=809d70322e7e450942f5";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    await removePoisonParents(actor);
    let level = actor.system.attributes.exhaustion;
    if (level > 0) await chrisPremades.utils.genericUtils.update(actor, {"system.attributes.exhaustion": Math.max(0, level - 3)});
}

registerItemMacros({
    identifier: "mmmRareHydrangeaDragonAntidote",
    name: "Hydrangea Dragon Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});
