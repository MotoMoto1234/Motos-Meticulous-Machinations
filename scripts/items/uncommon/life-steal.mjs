import {itemUse, warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {state} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

let drainACreatureId = "damageLifeStealI";

async function itemPreparationLifeSteal(w, p) {
    let {item, id} = p;

    if (!p.target) return warn("Choose one creature.");
    p.hp = state(item).storedHealing;
    if (id === drainACreatureId ? p.hp != null : p.hp == null)
        return warn("Drain once before using the transformed healing elixir.");
}

async function itemBenefitsLifeSteal(w, p) {
    let {item, id} = p,
        actor = p.target ?? w.actor;

    if (id === drainACreatureId) {
        let amount = w.damageList
            ?.find((d) => d.actorUuid === actor.uuid || d.targetUuid === w.targets.first()?.document.uuid)
            ?.damageDetail?.filter((d) => d.type === "necrotic")
            .reduce((n, d) => n + Math.max(0, d.value ?? 0), 0);
        if (amount == null) {
            ui.notifications.warn(
                "Damage was not resolved. Set storedHealing on the elixir after adjudicating the drain."
            );
            return;
        }
        await item.setFlag(mod, "storedHealing", amount);
    } else await actor.applyDamage(-p.hp);
}

registerItemMacros({
    identifier: "mmmUncommonLifeSteal",
    name: "Life-Steal",
    midi: {
        item: itemUse({beforeTargetCheck: itemPreparationLifeSteal, rollFinished: itemBenefitsLifeSteal})
    }
});
