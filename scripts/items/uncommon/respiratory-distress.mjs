import {itemUse, failed} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

async function endBreathing(t) {
    await MidiQOL.setReactionUsed(t.actor);
    await t.actor.endConcentration();
}

registerItemMacros({
    identifier: "mmmUncommonRespiratoryDistress",
    name: "Respiratory Distress",
    midi: {
        item: itemUse({
            async rollFinished(w) {
                for (let target of failed(w)) await endBreathing(target);
            }
        })
    }
});
