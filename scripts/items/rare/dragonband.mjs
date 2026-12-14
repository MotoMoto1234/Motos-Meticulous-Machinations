import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function wear({workflow}) {
    if (!workflow.item.system.equipped) {
        ui.notifications.warn("Equip the Dragonband before speaking its command word.");
        return true;
    }
}

async function excludeWearer({workflow}) {
    await chrisPremades.utils.workflowUtils.updateTargets(workflow, [...workflow.targets].filter(token => token.actor !== workflow.actor));
}

registerItemMacros({
    identifier: "mmmRareDragonband", name: "Dragonband",
    midi: {item: [{pass: "preItemRoll", priority: 10, macro: wear}, {pass: "preambleComplete", priority: 10, macro: excludeWearer}]}
});
