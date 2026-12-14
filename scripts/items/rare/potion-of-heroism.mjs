import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {reviewTemporaryHP} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let template = workflow.item.effects.contents[0].toObject();
    template.origin = workflow.item.uuid;
    let effect = await chrisPremades.utils.effectUtils.createEffect(actor, template);
    let amount = 10;
    if (effect && amount > actor.system.attributes.hp.temp) {
        await chrisPremades.utils.genericUtils.update(actor, {"system.attributes.hp.temp": amount});
    }
}

registerItemMacros({
    identifier: "mmmRarePotionOfHeroism",
    name: "Potion of Heroism",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});

registerItemMacros({
    identifier: "mmmRarePotionOfHeroismTempHP", name: "Potion of Heroism",
    effect: [{pass: "deleted", priority: 50, macro: reviewTemporaryHP}]
});
