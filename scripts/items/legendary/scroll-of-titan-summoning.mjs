import {registerMedkitRule, keepSummonProfiles} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {checkSummonPermission} from "../shared/titan-summons.mjs?mmm=c2c558221e75cd487e16";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

async function selectTitan({workflow}) {
    if (checkSummonPermission({workflow})) return true;
    if (workflow.activity.type === "summon") {
        let uuid = workflow.item.flags[moduleId]?.namedTitan;
        if (!uuid) return warn("Use Set Named Titan before reading this scroll.");
        let pack = game.packs.get(chrisPremades.utils.genericUtils.getCPRSetting("monsterCompendium"));
        let titan = await fromUuid(uuid, {strict: false});
        if (!pack?.visible || pack.documentName !== "Actor" || titan?.pack !== pack.collection || titan.type !== "npc" ||
            !workflow.activity.profiles?.some(profile => profile.uuid === uuid))
            return warn("Set Named Titan again with an accessible NPC in CPR’s Monster Compendium. The scroll is still available.");
        return;
    }
    if (workflow.activity.name !== "Set Named Titan") return;
    let names = [
        "Animal Lord",
        "Blob of Annihilation",
        "Colossus",
        "Elemental Cataclysm",
        "Empyrean",
        "Kraken",
        "Tarrasque"
    ];
    let gm = game.users.activeGM;
    if (!gm) return warn("An active GM chooses the scroll’s titan.");
    let session = {...promptSession(workflow.actor), userId: gm.id};
    let name = await buttons(session, workflow.item.name, "Which titan is named in this scroll?", [
        ...names.map((n) => [n, n]),
        ["Roll d100", "roll"]
    ]);
    if (name === "roll") {
        let roll = await new Roll("1d100").evaluate();
        name = names[Math.min(6, Math.floor((roll.total - 1) / 15))];
        await roll.toMessage({flavor: name, whisper: [gm.id]});
    }
    if (!names.includes(name)) return true;
    let packId = chrisPremades.utils.genericUtils.getCPRSetting("monsterCompendium");
    let pack = game.packs.get(packId);
    if (!pack?.visible || pack.documentName !== "Actor") return warn("Check CPR’s Monster Compendium setting for " + name + ".");
    let index = await pack.getIndex();
    let titanName = name.toLowerCase();
    let matches = index.filter(row => {
        let candidate = row.name.trim().toLowerCase();
        return row.type === "npc" && (candidate === titanName || candidate.startsWith(titanName + " (") || candidate.startsWith(titanName + ","));
    });
    if (!matches.length) return warn("Missing " + name + " in CPR’s Monster Compendium (" + pack.title + ").");
    let id = matches.length === 1 ? matches[0]._id : await buttons(session, name, "Choose the stat block.",
        matches.map(row => [row.name, row._id]));
    if (!matches.some(row => row._id === id)) return true;
    let actor = await pack.getDocument(id);
    if (!actor || actor.type !== "npc" || !pack.visible || chrisPremades.utils.genericUtils.getCPRSetting("monsterCompendium") !== packId)
        return warn("The titan or its configured compendium changed. Set the named titan again.");
    let uuid = actor.uuid;
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || workflow.aborted) return true;
    let summon = item.system.activities.find((a) => a.type === "summon");
    await item.update({
        ["system.activities." + summon.id + ".profiles"]: [
            {_id: foundry.utils.randomID(), name, count: "1", uuid}
        ],
        ["system.activities." + summon.id + ".name"]: "Summon " + name,
        ["flags." + moduleId + ".namedTitan"]: uuid
    });
    return true;
}

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTitanSummoning",
    name: "Scroll of Titan Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: selectTitan}
        ]
    }
});

registerMedkitRule("scrollOfTitanSummoning", ["namedTitan"], (item, changes, state) => {
    if (state.namedTitan) keepSummonProfiles(item, changes, {name: true});
});
