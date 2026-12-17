import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {keepStockMaximum} from "../../lib/utilities/stock.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";

let mod = "motos-meticulous-machinations";
let offered = new WeakMap();
let counting = new Set();
async function initialize(item) {
    if (item.flags[mod].counted) return true;
    if (counting.has(item.uuid) || item.system.quantity !== 1) { ui.notifications.warn("Separate one ring before counting its charges."); return false; }
    counting.add(item.uuid);
    try {
        let roll = await new Roll("1d3 + 3").evaluate();
        await item.update({"system.uses.max": String(roll.total), ["flags." + mod + ".counted"]: true});
        await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: item.actor}), flavor: "Ring of Misdirection · charges"});
        return true;
    } finally { counting.delete(item.uuid); }
}
async function prepare({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || !await initialize(item)) return true;
    if (workflow.activity.type === "utility" && workflow.activity.id === "CountMisdirect01") return true;
    if (!item.system.equipped || item.system.uses.spent >= Number(item.system.uses.max)) return true;
}
async function misdirect({workflow, trigger}) {
    let target = trigger.token, item = trigger.entity;
    if (!workflow.AoO || !workflow.hitTargets.has(target) || !item.system.equipped || MidiQOL.hasUsedReaction(target.actor)) return;
    let checked = offered.get(workflow) ?? new Set();
    if (checked.has(target.document.uuid)) return;
    checked.add(target.document.uuid); offered.set(workflow, checked);
    if (!await initialize(item) || item.system.uses.spent >= Number(item.system.uses.max)) return;
    let choice = await buttons(promptSession(target.actor), item.name, "Was this an opportunity attack, and do you use your reaction to let it hit the double?",
        [["Use Misdirection", "yes"], ["Keep the hit", "no"]]);
    if (choice !== "yes" || !workflow.hitTargets.has(target) || MidiQOL.hasUsedReaction(target.actor)) return;
    let spent = item.system.uses.spent;
    let use = await chrisPremades.utils.workflowUtils.completeActivityUse(item.system.activities.get("RingMisdirectUse"), {consume: {resources: true}, midiOptions: {
        targetUuids: [target.document.uuid], workflowOptions: {targetConfirmation: "none"}
    }}, {configure: false});
    if (!use || use.aborted || item.system.uses.spent <= spent) return;
    workflow.hitTargets.delete(target);
    workflow.hitTargetsEC?.delete(target);
    await chrisPremades.utils.workflowUtils.updateTargets(workflow, [...workflow.targets].filter(token => token !== target));
    ui.notifications.info("The double takes the hit. Move it and the wearer up to their remaining speed.");
}

async function deplete({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (workflow.aborted || !item || !item.flags[mod]?.counted || item.system.uses.spent < Number(item.system.uses.max)) return;
    await chrisPremades.utils.genericUtils.update(item, {name: "Nonmagical Ring", "system.properties": [...item.system.properties].filter(value => value !== "mgc"),
        "flags.chris-premades.-=info": null, "flags.chris-premades.-=macros": null,
        "system.activities": Object.fromEntries(item.system.activities.map(a => ["-=" + a.id, null]))});
}

registerItemMacros({identifier: "mmmRareMisdirectionRing", name: "Ring of Misdirection", midi: {
    item: [{pass: "preItemRoll", priority: 30, macro: prepare}, {pass: "rollFinished", priority: 50, macro: deplete}],
    actor: [{pass: "targetAttackRollComplete", priority: 10, macro: misdirect}]
}});

registerMedkitRule("ringOfMisdirection", ["counted"], keepStockMaximum);
