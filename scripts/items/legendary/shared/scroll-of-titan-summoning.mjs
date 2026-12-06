import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {buttons, promptSession} from "../../../prompts.mjs";
import {idOf, indexedDocuments, moduleId, warn} from "../../../legendary-consumables.mjs";

async function selectTitan(workflow) {
    if (workflow.activity.type === "summon" && !workflow.activity.canSummon)
        return warn("A user with D&D 5e summoning and token creation permission must read this scroll.");
    if (
        idOf(workflow.item) === "scrollOfTitanSummoning" &&
        workflow.activity.type === "summon" &&
        !workflow.item.flags[moduleId]?.namedTitan
    )
        return warn("Use Set Named Titan before reading this scroll.");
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
    let match = (a) => a.type === "npc" && a.name.toLowerCase().includes(name.toLowerCase());
    let docs = [...game.actors.filter(match), ...(await indexedDocuments("Actor", [], match))];
    if (!docs.length)
        return warn("No accessible stat block for " + name + ". Import it or add its UUID to the summon profile.");
    let uuid =
        docs.length === 1
            ? docs[0].uuid
            : await buttons(
                  session,
                  name,
                  "Choose the stat block.",
                  docs.map((d) => [d.name + " · " + (d.book ?? "World"), d.uuid])
              );
    if (!uuid) return true;
    let item = workflow.actor.items.get(workflow.item.id);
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

Hooks.on("dnd5e.preSummonToken", (activity, profile, config) => {
    if (!["scrollOfTitanSummoning", "scrollOfTarrasqueSummoning"].includes(idOf(activity.item))) return;
    Object.assign(config.tokenUpdates, {actorLink: false, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE});
    foundry.utils.setProperty(config.tokenUpdates, "flags." + moduleId + ".hostileTitan", true);
});

export {selectTitan};

export async function removeDefeatedTitan(actor) {
    if (actor.isToken && actor.token.flags[moduleId]?.hostileTitan) await actor.token.delete();
}

async function onSelecttitan({workflow}) {
    return await selectTitan(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryScrollOfTitanSummoning",
    name: "Scroll of Titan Summoning",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onSelecttitan}
        ]
    }
});
