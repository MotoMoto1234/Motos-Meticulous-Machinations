import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onRegenerateAtTurnStart({trigger}) {
    await game.modules.get("motos-meticulous-machinations")?.api?.restorativeGear?.regenerate(trigger);
}

registerItemMacros({
    identifier: "mmmRareMosshideTrollBelt",
    name: "Mosshide Troll Belt",
    combat: [
        {pass: "turnStart", priority: 50, macro: onRegenerateAtTurnStart}
    ]
});
