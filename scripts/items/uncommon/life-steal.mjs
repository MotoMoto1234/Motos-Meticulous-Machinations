import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, state, warn} from "../../uncommon-consumables.mjs";

async function itemPreparationLifeSteal(w, p) {
    let {item, name} = p;

    if (!p.target) return warn("Choose one creature.");
    p.hp = state(item).storedHealing;
    if (name === "Drain a Creature" ? p.hp != null : p.hp == null)
        return warn("Drain once before using the transformed healing elixir.");
}

async function itemBenefitsLifeSteal(w, p) {
    let {item, name} = p,
        actor = p.target ?? w.actor;

    if (name === "Drain a Creature") {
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

export {itemBenefitsLifeSteal, itemPreparationLifeSteal};

export let lifeStealActivities = {
    beforeTargetCheck: itemPreparationLifeSteal,
    rollFinished: itemBenefitsLifeSteal
};

registerItemMacros({
    identifier: "mmmUncommonLifeSteal",
    name: "Life-Steal",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
