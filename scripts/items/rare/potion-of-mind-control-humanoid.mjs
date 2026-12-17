import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareSpellFeature, takeSpellFeature} from "../shared/configured-cast-spells.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {grantConsumableAction} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let feature = takeSpellFeature(workflow);
    if (feature) await grantConsumableAction(actor, workflow.item, feature);
}

registerItemMacros({
    identifier: "mmmRareMindControlHumanoid",
    name: "Potion of Mind Control (Humanoid)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSpellFeature},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});
