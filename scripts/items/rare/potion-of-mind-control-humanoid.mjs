import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {prepareSpellFeature, takeSpellFeature} from "../shared/configured-cast-spells.mjs?mmm=24370fded662eafe645f";
import {grantConsumableAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";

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
