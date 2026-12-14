import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {createItemEffect, findItemEffect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {grantFeature} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {action, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

async function drink({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let parent = await createItemEffect(actor, workflow.item, {
        seconds: 3600,
        flags: {inquisitor: true},
        macros: {effect: ["mmmInquisitorExpiry"]}
    });
    let sever = action("SeverAttunements", "Sever All Attunements");
    await grantFeature(parent, [sever], {midi: {item: ["mmmSever"]}}, sever.name);
}

async function onExpiry({trigger: {entity, options}}) {
    if (options?.["expiry-reason"] !== "times-up:expired") return;
    let actor = entity.parent;
    if (!actor.items.some(item => item.system.attuned)) return;
    await actor.update({"system.attributes.hp.value": 0});
    await actor.toggleStatusEffect("dead", {active: true});
}

async function sever({workflow}) {
    if (workflow.aborted || !findItemEffect(workflow.actor, "inquisitor")) return;
    let updates = workflow.actor.items
        .filter((i) => i.system.attuned)
        .map((i) => ({_id: i.id, "system.attuned": false}));
    if (updates.length) await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(workflow.actor, "Item", updates);
}

function blockAttunement(item, changes) {
    if (changes.system?.attuned === true && !item.system.attuned && findItemEffect(item.actor, "inquisitor")) {
        warn("Inquisitor’s Draught prevents attunement.");
        return false;
    }
}

Hooks.on("preUpdateItem", blockAttunement);

Hooks.on("preCreateItem", item => {
    if (item.system.attuned && findItemEffect(item.actor, "inquisitor")) item.updateSource({"system.attuned": false});
});

registerItemMacros({
    identifier: "mmmLegendaryInquisitorsDraught",
    name: "Inquisitor's Draught",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareIntake},
            {pass: "rollFinished", priority: 50, macro: drink}
        ]
    }
});

registerItemMacros({
    identifier: "mmmSever",
    name: "Sever attunements",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: sever}
        ]
    }
});

registerItemMacros({
    identifier: "mmmInquisitorExpiry",
    name: "Inquisitor's Draught",
    effect: [{pass: "deleted", priority: 50, macro: onExpiry}]
});
