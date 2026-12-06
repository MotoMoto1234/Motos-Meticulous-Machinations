import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onScythePowers({workflow}) {
    await game.modules.get("motos-meticulous-machinations")?.api?.soulScythe?.itemUse(workflow);
}

async function onExtinguishWhenStowed({trigger}) {
    await game.modules.get("motos-meticulous-machinations")?.api?.soulScythe?.stow(trigger.entity);
}

registerItemMacros({
    identifier: "mmmLegendarySoulSearingScythe",
    name: "Soul-Searing Scythe",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onScythePowers}
        ]
    },
    item: [
        {pass: "updated", priority: 50, macro: onExtinguishWhenStowed}
    ]
});
