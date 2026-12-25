import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {prepareSpellFeature, takeSpellFeature} from "../shared/configured-cast-spells.mjs?mmm=4f20b322f76d35425579";
import {grantConsumableAction} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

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
