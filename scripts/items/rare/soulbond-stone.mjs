import {registerMedkitRule, keepBoundActivities} from "../../lib/utilities/medkit.mjs?mmm=e2c636f045d744196ea5";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=e2c636f045d744196ea5";

async function capture({workflow}) {
    if (workflow.activity.id !== "BindSoulFragment") return;
    let target = workflow.targets.first();
    if (workflow.targets.size !== 1 || !target?.actor) {
        ui.notifications.warn("Choose the recently deceased creature.");
        return true;
    }
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || item.flags["motos-meticulous-machinations"].sealedSpirit) return true;
    let answer = await buttons(promptSession(workflow.actor), item.name, "Did " + foundry.utils.escapeHTML(target.name) + " die less than one minute ago?",
        [["Bind this soul fragment", "bind"], ["Cancel", "cancel"]]);
    if (answer !== "bind" || !item.system.activities.has("BindSoulFragment")) return true;
    let cast = foundry.utils.deepClone(item.flags["motos-meticulous-machinations"].speakWithSoul);
    let spell = await findConfiguredSpell(item, "Speak with Dead");
    if (!spell) return true;
    cast.spell.uuid = spell.uuid;
    cast.name = "Speak with " + target.name;
    await item.update({
        "flags.motos-meticulous-machinations.sealedSpirit": {
            name: target.name, uuid: target.actor.uuid, capture: item.system.activities.get("BindSoulFragment").toObject()
        },
        "system.activities.-=BindSoulFragment": null, ["system.activities." + cast._id]: cast
    });
    return true;
}

Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    for (let row of updates.item) {
        let remaining = row["system.quantity"] ?? row.system?.quantity;
        if (!(remaining > 0) || (row["system.uses.spent"] ?? row.system?.uses?.spent) !== 0) continue;
        let stone = activity.actor.items.get(row._id);
        let flags = stone?.flags["motos-meticulous-machinations"];
        if (!flags?.speakWithSoul || !flags.sealedSpirit?.capture || remaining !== stone.system.quantity - 1) continue;
        row["flags.motos-meticulous-machinations.-=sealedSpirit"] = null;
        row["system.activities.-=" + flags.speakWithSoul._id] = null;
        row["system.activities.BindSoulFragment"] = flags.sealedSpirit.capture;
    }
});

registerItemMacros({
    identifier: "mmmRareSoulbondStone", name: "Soulbond Stone",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: capture}]}
});

registerMedkitRule("soulbondStone", [], (item, changes, state) => {
    if (!state.sealedSpirit) return;
    let flags = changes.flags["motos-meticulous-machinations"] ??= {};
    let capture = changes.system.activities?.BindSoulFragment ?? state.sealedSpirit.capture;
    flags.sealedSpirit = {...state.sealedSpirit, capture};
    let template = flags.speakWithSoul;
    if (!template || !changes.system.activities) return;
    keepBoundActivities(item, changes, "BindSoulFragment", template._id, {template});
});
