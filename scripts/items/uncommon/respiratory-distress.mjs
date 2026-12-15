import {itemUse, failed} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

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
