import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {utils} from "../../shared/monster-meals.mjs";

let skrapyardSosigLegendary = {flesh: "lightning", pick: ["egg"]};

async function gainSosigTempHP(effect, plan) {
    if (plan.id !== "skrapyardSosigLegendary") return;
    let actor = effect.parent;
    let hp = Math.max(1, (plan.uncommon ? 0 : 2) + actor.system.abilities.cha.mod);
    if ((actor.system.attributes.hp.temp ?? 0) < hp)
        await utils().genericUtils.update(actor, {"system.attributes.hp.temp": hp});
}

export {gainSosigTempHP, skrapyardSosigLegendary};

registerItemMacros({
    identifier: "mmmLegendarySkrapyardSosig",
    name: "Skrapyard Sosig",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});
