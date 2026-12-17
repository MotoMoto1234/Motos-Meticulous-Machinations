import {itemUse, roll, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {state} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let checkPropellerWhenSpellEndsId = "3cd090c0f70eacf4";

async function extendedPreparationPropeller(w, p) {
    let {item} = p;
    let flags = state(item);
    if (flags.broken) return warn("The helm has lost its magic.");
}

async function extendedBenefitsPropeller(w, p) {
    let {item, id} = p,
        actor = p.target ?? w.actor;
    if (id === checkPropellerWhenSpellEndsId) {
        if ((await roll("1d2", item.name, actor)) === 1) {
            await item.setFlag(mod, "broken", true);
            ui.notifications.info("The propeller loses its magic.");
        }
    }
}

registerItemMacros({
    identifier: "mmmUncommonPropellerHelm",
    name: "Propeller Helm",
    midi: {
        item: itemUse({preItemRoll: extendedPreparationPropeller, rollFinished: extendedBenefitsPropeller})
    }
});
