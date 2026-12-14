import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";

async function damageDealt({workflow, trigger}) {
    if (workflow.aborted || !workflow.damageList?.some(entry => entry.hpDamage > 0 || entry.tempDamage > 0)) return;
    await chrisPremades.utils.genericUtils.remove(trigger.entity);
}

registerItemMacros({identifier: "mmmRarePotionInvisibility", name: "Potion of Invisibility", midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}]}});
registerItemMacros({identifier: "mmmPotionInvisible", name: "Potion of Invisibility", midi: {actor: [{pass: "rollFinished", priority: 50, macro: damageDealt}]}});
