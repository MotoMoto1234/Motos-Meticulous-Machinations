import {registerItemMacros} from "../shared/register-item-macros.mjs";

async function onRemoveArmorWardWhenUnworn({trigger}) {
    await game.modules.get("motos-meticulous-machinations")?.api?.restorativeGear?.unwornArmor(trigger.entity);
}

registerItemMacros({
    identifier: "mmmRareSalubriousPlateArmor",
    name: "Salubrious Plate Armor",
    item: [
        {pass: "updated", priority: 50, macro: onRemoveArmorWardWhenUnworn}
    ]
});
