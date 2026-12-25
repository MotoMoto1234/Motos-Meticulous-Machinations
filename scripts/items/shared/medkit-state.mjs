import {hasRegisteredItemMacros} from "./register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {inscriptionIdentifier, restoreInscriptionName, restoreMedkitState} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";

function isMachinationsMedkit(changes, info) {
    let scope = "motos-meticulous-machinations";
    if (info.source) return info.source.startsWith(scope + ".");
    if (changes.flags[scope] || [changes, ...(changes.effects ?? [])].some(hasRegisteredItemMacros)) return true;
    if (changes.system.type?.value !== "ammo") return false;
    let onUse = changes.flags["midi-qol"]?.onUseMacroName ?? "";
    return onUse.includes("function.CONFIG.MachinationsAmmunition.") ||
        (onUse.includes("]ItemMacro") && changes.flags.dae?.macro?.command?.includes(`game.modules.get("${scope}").api.ammunition.`));
}

function preserveMedkitState(item, changes, options) {
    let applied = changes.flags?.["==chris-premades"]?.info;
    if (applied?.identifier && applied.identifier === inscriptionIdentifier(item) &&
        (!applied.source || applied.source === "motos-meticulous-machinations.machinations-items")) {
        restoreInscriptionName(item, changes);
        return;
    }
    if (options?.diff !== false || options.recursive !== false || !changes.system) return;
    let next = changes.flags?.["chris-premades"]?.info;
    if (!next?.identifier || next.identifier !== item.flags?.["chris-premades"]?.info?.identifier) return;
    if (!isMachinationsMedkit(changes, next)) return;
    if (inscriptionIdentifier(item)) restoreInscriptionName(item, changes);
    else if (!item.actor) return;

    if (item.system.quantity != null) changes.system.quantity = item.system.quantity;
    if (changes.system.uses && item.system.uses) changes.system.uses.spent = item.system.uses.spent;
    restoreMedkitState(item, changes, next.identifier);
    for (let [id, activity] of Object.entries(changes.system.activities ?? {})) {
        let previous = item.system.activities?.get?.(id) ?? item.system.activities?.[id];
        if (activity.uses && previous?.uses?.spent != null) activity.uses.spent = previous.uses.spent;
    }
}

Hooks.on("preUpdateItem", preserveMedkitState);

Hooks.once("init", () => {
    let fields = CONFIG.Item.compendiumIndexFields;
    if (!fields.includes("flags.chris-premades.info.aliases")) fields.push("flags.chris-premades.info.aliases");
});
