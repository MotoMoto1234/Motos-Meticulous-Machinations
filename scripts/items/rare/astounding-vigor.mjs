import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {reviewTemporaryHP} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let template = workflow.item.effects.contents[0].toObject();
    template.origin = workflow.item.uuid;
    let effect = await chrisPremades.utils.effectUtils.createEffect(actor, template);
    let amount = actor.system.attributes.hp.effectiveMax;
    if (effect && amount > actor.system.attributes.hp.temp) {
        await chrisPremades.utils.genericUtils.update(actor, {"system.attributes.hp.temp": amount});
    }
}

registerItemMacros({
    identifier: "mmmRareAstoundingVigor",
    name: "Astounding Vigor",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});

registerItemMacros({
    identifier: "mmmRareAstoundingVigorTempHP", name: "Astounding Vigor",
    effect: [{pass: "deleted", priority: 50, macro: reviewTemporaryHP}]
});
