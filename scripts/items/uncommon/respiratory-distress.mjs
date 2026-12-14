import {itemUse, failed} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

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
