import {registerMedkitRule, keepSummonProfiles} from "../../lib/utilities/medkit.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=24370fded662eafe645f";

let mod = "motos-meticulous-machinations";
let pending = new Set();
let completed = new WeakSet();

async function use({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || pending.has(item.uuid)) return true;
    if (item.system.quantity !== 1) { ui.notifications.warn("Separate one wristlet from the stack before assigning its beads."); return true; }
    if (workflow.activity.type !== "summon") {
        if (item.flags[mod].beadStock) return true;
        pending.add(item.uuid);
        try {
            let count = await new Roll("1d6 + 3").evaluate();
            let dice = await new Roll(String(count.total) + "d10").evaluate();
            let choices = item.system.activities.filter(activity => activity.type === "summon").sort((a, b) => a.sort - b.sort);
            let patch = {["flags." + mod + ".beadStock"]: true};
            for (let [index, activity] of choices.entries()) patch["system.activities." + activity.id + ".uses.max"] = String(dice.dice[0].results.filter(entry => entry.result === index + 1).length);
            await item.update(patch);
            await dice.toMessage({speaker: ChatMessage.getSpeaker({actor: item.actor}), flavor: "Wyrmling Wristlet · " + count.total + " beads"});
        } finally { pending.delete(item.uuid); }
        return true;
    }
    let a = item.system.activities.get(workflow.activity.id);
    if (!item.flags[mod].beadStock || !(Number(a.uses.max) > (a.uses.spent ?? 0))) {
        ui.notifications.warn("Initialize the wristlet and choose a color with a bead remaining."); return true;
    }
    if (!await bindMonsterProfile(item, a, a.name + " Dragon Wyrmling")) return true;
}

Hooks.on("dnd5e.preSummonToken", (activity, profile, config) => {
    if (!activity.item.flags[mod]?.wyrmlingWristlet) return;
    config.tokenUpdates.actorLink = false;
    config.tokenUpdates.disposition = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    foundry.utils.setProperty(config.tokenUpdates, "flags." + mod, {...foundry.utils.getProperty(config.tokenUpdates, "flags." + mod),
        initiativeHolder: activity.getUsageToken()?.uuid, summonExpires: game.time.worldTime + 3600, dismissOnDeath: true});
});
Hooks.on("dnd5e.postSummon", async (activity, profile, tokens) => {
    let item = activity.actor?.items.get(activity.item.id), doc = tokens[0];
    if (!item?.flags[mod]?.wyrmlingWristlet || !doc || completed.has(doc)) return;
    completed.add(doc);
    let a = item.system.activities.get(activity.id);
    if (!(Number(a.uses.max) > (a.uses.spent ?? 0))) { await chrisPremades.utils.genericUtils.remove(doc); return; }
    let previous = item.flags[mod].placedSummon && await fromUuid(item.flags[mod].placedSummon);
    await item.update({["flags." + mod + ".placedSummon"]: doc.uuid, ["system.activities." + a.id + ".uses.spent"]: (a.uses.spent ?? 0) + 1});
    if (previous && previous.uuid !== doc.uuid) await chrisPremades.utils.genericUtils.remove(previous);
    let holder = game.combat?.combatants.find(entry => entry.token?.uuid === doc.flags[mod]?.initiativeHolder);
    if (holder?.initiative != null && !game.combat.combatants.some(entry => entry.token?.uuid === doc.uuid)) {
        await chrisPremades.utils.genericUtils.createEmbeddedDocuments(game.combat, "Combatant", [{tokenId: doc.id, sceneId: doc.parent.id, actorId: doc.actorId, initiative: holder.initiative}]);
    }
    if (item.system.activities.filter(activity => activity.type === "summon").every(activity => Number(activity.uses.max) <= activity.uses.spent)) {
        await item.update({name: "Nonmagical Wristlet", "system.properties": [...item.system.properties].filter(key => key !== "mgc"), ["flags." + mod + ".wyrmlingWristlet"]: false, "flags.chris-premades.-=info": null, "flags.chris-premades.macros.midi.item": [], "system.activities": Object.fromEntries(item.system.activities.map(activity => ["-=" + activity.id, null]))});
    }
});

registerItemMacros({identifier: "mmmRareWyrmlingWristlet", name: "Wyrmling Wristlet", midi: {item: [{pass: "preItemRoll", priority: 30, macro: use}]}});

registerMedkitRule("wyrmlingWristlet", ["beadStock", "placedSummon"], (item, changes, state) => {
    if (state.beadStock) keepSummonProfiles(item, changes, {maximum: true});
});
