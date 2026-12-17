import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function damageDealt({workflow, trigger}) {
    if (workflow.aborted || !workflow.damageList?.some(entry => entry.hpDamage > 0 || entry.tempDamage > 0)) return;
    await chrisPremades.utils.genericUtils.remove(trigger.entity);
}

registerItemMacros({identifier: "mmmRarePotionInvisibility", name: "Potion of Invisibility", midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}]}});
registerItemMacros({identifier: "mmmPotionInvisible", name: "Potion of Invisibility", midi: {actor: [{pass: "rollFinished", priority: 50, macro: damageDealt}]}});
