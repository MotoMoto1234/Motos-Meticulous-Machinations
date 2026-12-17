import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function drink({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let hp = actor.system.attributes.hp;
    let max = hp.effectiveMax ?? hp.max;
    let updates = {"system.attributes.hp.value": max};
    if (hp.value > max / 2) updates["system.attributes.hp.temp"] = Math.max(hp.temp ?? 0, Math.floor(max / 2));
    await chrisPremades.utils.genericUtils.update(actor, updates);
}

registerItemMacros({
    identifier: "mmmLegendaryPotionOfHealing",
    name: "Potion of Healing",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareIntake},
            {pass: "rollFinished", priority: 50, macro: drink}
        ]
    }
});
