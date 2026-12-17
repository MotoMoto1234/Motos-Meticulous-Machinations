import {itemUse, failed} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
