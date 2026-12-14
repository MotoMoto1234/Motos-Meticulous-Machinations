import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

let daggers = new WeakMap();

async function prepareFlip({workflow}) {
    let coin = owned(workflow);
    if (workflow.aborted || !coin) return true;
    if (coin.system.quantity < 1 || coin.system.uses.spent) return warn("This coin has already been flipped.");
    let {genericUtils, compendiumUtils} = chrisPremades.utils;
    let id = genericUtils.getCPRSetting("itemCompendium");
    let pack = game.packs.get(id);
    if (pack?.visible && pack.documentName === "Item") {
        for (let rules of [genericUtils.getRules(workflow.item), undefined]) {
            let dagger = await compendiumUtils.getItemFromCompendium(id, "Dagger", {
                rules, matchType: "weapon", ignoreNotFound: true
            });
            if (!dagger || dagger.type !== "weapon" || dagger.system.properties.has("mgc") ||
                ["uncommon", "rare", "veryRare", "legendary", "artifact"].includes(dagger.system.rarity)) continue;
            let data = dagger.toObject();
            delete data._id;
            data.system.quantity = 1;
            daggers.set(workflow, data);
            return;
        }
    }
    return warn("Coin's Edge needs a mundane Dagger in CPR's Item Compendium.");
}

async function flip({workflow}) {
    let data = daggers.get(workflow);
    daggers.delete(workflow);
    let coin = owned(workflow);
    if (workflow.aborted || !data || !coin?.system.uses.spent) return;
    try {
        let created = await chrisPremades.utils.itemUtils.createItems(workflow.actor, [data]);
        if (!created?.length) throw new Error("The dagger could not be added to the actor.");
    } catch (error) {
        await coin.update({"system.uses.spent": 0});
        throw error;
    }
    if (coin.system.quantity > 1) await coin.update({"system.quantity": coin.system.quantity - 1, "system.uses.spent": 0});
    else await chrisPremades.utils.genericUtils.remove(coin);
}

registerItemMacros({
    identifier: "mmmCommonCoinsEdge",
    name: "Coin's Edge",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareFlip},
        {pass: "rollFinished", priority: 50, macro: flip}
    ]}
});
