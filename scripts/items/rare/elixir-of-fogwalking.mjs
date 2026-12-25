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
    identifier: "mmmRareElixirOfFogwalking",
    name: "Elixir of Fogwalking",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSpellFeature},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});

function fogStep(workflow) {
    let activity = workflow.item?.system?.linkedActivity;
    return activity?.id === "MistyFogStep0001" && activity.item.flags["motos-meticulous-machinations"]?.fogwalking;
}

async function stepResistance({workflow}) {
    if (workflow.aborted || !fogStep(workflow) || protectedSteps.has(workflow)) return;
    protectedSteps.add(workflow);
    let data = workflow.item.system.linkedActivity.item.flags["motos-meticulous-machinations"].stepResistance;
    await chrisPremades.utils.effectUtils.createEffect(workflow.actor, {...foundry.utils.deepClone(data), origin: workflow.item.uuid});
}

let protectedSteps = new WeakSet();
registerItemMacros({identifier: "mmmRareFogwalkingEffect", name: "Elixir of Fogwalking",
    midi: {actor: [{pass: "rollFinished", priority: 50, macro: stepResistance}]}});
