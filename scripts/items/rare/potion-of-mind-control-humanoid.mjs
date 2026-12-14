import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareSpellFeature, takeSpellFeature} from "../shared/configured-cast-spells.mjs?mmm=2fbf96c57a942fd1079a";
import {grantConsumableAction} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";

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
