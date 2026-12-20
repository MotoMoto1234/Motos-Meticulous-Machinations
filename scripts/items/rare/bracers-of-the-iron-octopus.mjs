import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let id = item => item.flags[mod]?.ironOctopus;

async function use({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    let summoned = item?.flags[mod].placedSummon && await fromUuid(item.flags[mod].placedSummon);
    if (!item) return true;
    if (workflow.activity.type !== "summon") {
        if (summoned) await chrisPremades.utils.genericUtils.remove(summoned);
        return true;
    }
    if (summoned || !item.system.equipped || item.system.quantity !== 1) {
        ui.notifications.warn("Equip a single pair of untransformed bracers before summoning."); return true;
    }
    if (!await bindMonsterProfile(item, workflow.activity, "Giant Octopus")) return true;
}

Hooks.on("dnd5e.preSummonToken", (activity, profile, config) => {
    if (!id(activity.item)) return;
    config.tokenUpdates.actorLink = false;
    foundry.utils.setProperty(config.tokenUpdates, "flags." + mod + ".octopusBracers", activity.item.uuid);
    config.actorUpdates["system.details.type.value"] = "construct";
    config.actorUpdates["system.attributes.hp.value"] = config.actor.system.attributes.hp.effectiveMax;
    config.actorUpdates.effects.push({
        _id: foundry.utils.randomID(),
        name: activity.item.name,
        img: activity.item.img,
        origin: activity.item.uuid,
        transfer: false,
        flags: {
            dae: {specialDuration: ["zeroHP"]},
            "chris-premades": {macros: {effect: ["mmmRareIronOctopus"]}}
        }
    });
});
Hooks.on("dnd5e.postSummon", async (activity, profile, tokens) => {
    if (!id(activity.item) || !tokens[0]) return;
    await chrisPremades.utils.genericUtils.update(activity.item, {["flags." + mod + ".placedSummon"]: tokens[0].uuid, "system.equipped": false});
});
async function shatter({trigger}) {
    if (trigger.options?.["expiry-reason"] !== "midi-qol:zeroHP") return;
    let effect = trigger.entity;
    let doc = effect.parent.token;
    if (!doc || !effect.origin || doc.flags[mod]?.octopusBracers !== effect.origin) return;
    let item = await fromUuid(effect.origin);
    if (item?.flags[mod]?.placedSummon === doc.uuid) await chrisPremades.utils.genericUtils.remove(item);
    if (doc.parent.tokens.has(doc.id)) await doc.delete();
}

Hooks.on("deleteToken", async doc => {
    if (!doc.flags[mod]?.octopusBracers || game.users.activeGM?.id !== game.user.id) return;
    let item = await fromUuid(doc.flags[mod].octopusBracers);
    if (item?.flags[mod]?.placedSummon === doc.uuid) await item.update({["flags." + mod + ".-=placedSummon"]: null});
});

registerItemMacros({identifier: "mmmRareIronOctopus", name: "Bracers of the Iron Octopus",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: use}]},
    effect: [{pass: "deleted", priority: 50, macro: shatter}]});

registerMedkitRule("bracersOfTheIronOctopus", ["placedSummon"], (item, changes, state) => {
    if (state.placedSummon) changes.system.equipped = false;
});
