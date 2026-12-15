import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

let sources = new WeakMap();

async function prepare({workflow}) {
    let {genericUtils, compendiumUtils} = chrisPremades.utils;
    let id = genericUtils.getCPRSetting("monsterCompendium");
    let pack = game.packs.get(id);
    if (!workflow.token || !game.users.activeGM) {
        ui.notifications.warn("Place the summoner on the scene and connect a GM before pouring the cocktail.");
        return true;
    }
    if (pack?.visible && pack.documentName === "Actor") {
        let actor = await compendiumUtils.getItemFromCompendium(id, "Corrupted Muk", {matchType: "npc", ignoreNotFound: true});
        if (actor?.type === "npc") {
            sources.set(workflow, actor);
            return;
        }
    }
    ui.notifications.warn("Corrupted Muk is missing or inaccessible in CPR's Monster Compendium (" + (id || "unset") + "). The cocktail is still available.");
    return true;
}

async function pour({workflow}) {
    let actor = sources.get(workflow);
    sources.delete(workflow);
    if (!actor || workflow.aborted) return;
    let placed = await chrisPremades.Summons.spawn([{document: actor, amount: 10}], {}, workflow.item, workflow.token,
        {animation: "none", initiativeType: "group"});
    if (placed?.length !== 10) ui.notifications.warn("Placed " + (placed?.length ?? 0) + " of 10 Corrupted Muks. The GM can place the remaining summons from the same dose.");
}

registerItemMacros({identifier: "mmmRareCorruptionCocktail", name: "Carla Cackletooth's Corruption Cocktail",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: prepare}, {pass: "rollFinished", priority: 50, macro: pour}]}});
