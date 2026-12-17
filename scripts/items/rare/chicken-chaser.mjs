import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let template = foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].chickenStampede);
    await chrisPremades.utils.itemUtils.createItems(actor, [{
        type: "feat", name: "Chicken Chaser · Chicken Speech and Stampede", img: workflow.item.img, system: {activities: {[template._id]: template}},
        flags: {"chris-premades": {macros: {midi: {item: ["mmmRareChickenStampede"]}}}}
    }]);
}

registerItemMacros({
    identifier: "mmmRareChickenChaser",
    name: "Chicken Chaser",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});

registerItemMacros({
    identifier: "mmmRareChickenStampede", name: "Chicken Stampede",
    midi: {item: [{pass: "preambleComplete", priority: 10, macro: async ({workflow}) => {
        await chrisPremades.utils.workflowUtils.updateTargets(workflow, [...workflow.targets].filter(token => token.actor !== workflow.actor));
    }}]}
});
