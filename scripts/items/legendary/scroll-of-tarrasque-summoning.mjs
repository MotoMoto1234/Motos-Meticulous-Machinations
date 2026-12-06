import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onSelecttitan({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.selectTitan(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTarrasqueSummoning",
    name: "Scroll of Tarrasque Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onSelecttitan}
        ]
    }
});
