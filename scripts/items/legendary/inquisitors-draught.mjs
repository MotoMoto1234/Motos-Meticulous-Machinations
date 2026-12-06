import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {action, active, effect, feature, state, utils, warn} from "../../legendary-consumables.mjs";

async function drinkInquisitorsDraught(workflow, plan) {
    let {actor} = plan;
    let item = workflow.item;
    let parent = await effect(actor, item, item.name, 3600, {inquisitor: true});
    await feature(
        actor,
        item,
        parent,
        "Sever All Attunements",
        [action("SeverAttunements", "Sever All Attunements")],
        {midi: {item: ["mmmSever"]}}
    );
}

async function endInq(marker, options) {
    if (
        state(marker).inquisitor &&
        options["expiry-reason"] === "times-up:expired" &&
        marker.parent.items.some((i) => i.system.attuned)
    ) {
        await marker.parent.update({"system.attributes.hp.value": 0});
        await marker.parent.toggleStatusEffect("dead", {active: true});
    }
}

async function sever(workflow) {
    if (!active(workflow.actor, "inquisitor")) return;
    let updates = workflow.actor.items
        .filter((i) => i.system.attuned)
        .map((i) => ({_id: i.id, "system.attuned": false}));
    if (updates.length) await utils().genericUtils.updateEmbeddedDocuments(workflow.actor, "Item", updates);
}

function blockAttunement(item, changes) {
    if (changes.system?.attuned === true && !item.system.attuned && active(item.actor, "inquisitor")) {
        warn("Inquisitor’s Draught prevents attunement.");
        return false;
    }
}

Hooks.on("preUpdateItem", blockAttunement);

export {drinkInquisitorsDraught, endInq, sever};

export function preventAttunement(item) {
    if (item.system.attuned && active(item.actor, "inquisitor")) item.updateSource({"system.attuned": false});
}

export let inquisitorsDraughtActivities = {rollFinished: drinkInquisitorsDraught};

async function onPreparepotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.preparePotion(workflow);
}

async function onDrinkpotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.drinkPotion(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryInquisitorsDraught",
    name: "Inquisitor's Draught",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPreparepotion},
            {pass: "rollFinished", priority: 50, macro: onDrinkpotion}
        ]
    }
});

registerItemMacros({
    identifier: "mmmSever",
    name: "Sever attunements",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: async ({workflow}) => { await sever(workflow); }}
        ]
    }
});
