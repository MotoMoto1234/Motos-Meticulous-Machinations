import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    action,
    completed,
    cpr,
    idOf,
    indexedDocuments,
    moduleId,
    utils,
    warn
} from "../../legendary-consumables.mjs";
import {buttons, promptSession} from "../../prompts.mjs";

async function bindScroll(workflow) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (workflow.activity.name === "Copy into Spellbook") {
        if (!workflow.actor.items.some((i) => i.type === "class" && i.system.identifier === "wizard"))
            return warn("A wizard must copy the scroll.");
        let [roll] = (await workflow.actor.rollSkill({skill: "arc", ability: "int", target: 19})) ?? [];
        if (!roll) return true;
        workflow.mmmCopySucceeded = roll.total >= 19;
        return;
    }
    if (workflow.activity.name !== "Choose Inscribed Spell") return;
    let match = (a) => a.type === "spell" && a.system?.level === 9;
    let docs = await indexedDocuments("Item", ["system.level"], match);
    docs.push(...game.items.filter(match));
    if (!docs.length) return warn("No accessible 9th-level spells are available.");
    let uuid = await buttons(
        promptSession(workflow.actor),
        item.name,
        "Choose the spell inscribed on this scroll.",
        docs
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((d) => [d.name + " · " + (d.book ?? "World"), d.uuid])
    );
    if (!uuid) return true;
    let spell = await fromUuid(uuid);
    if (!spell || !match(spell)) return true;
    let cast = action("ReadBoundScroll9", "Cast " + spell.name, "cast");
    Object.assign(cast, {
        activation: {override: false},
        range: {override: false},
        target: {override: false},
        duration: {override: false},
        spell: {
            uuid,
            level: 9,
            spellbook: false,
            properties: ["material"],
            challenge: {attack: 11, save: 19, override: true}
        }
    });
    let copy = action("CopyBoundScroll9", "Copy into Spellbook");
    let lost = action("LoseBoundScroll9", "Failed Casting Check");
    lost.midiProperties = {automationOnly: true};
    for (let a of [cast, copy, lost])
        a.consumption = {targets: [{type: "itemUses", target: "", value: "1"}], spellSlot: false};
    await item.update({
        name: "Spell Scroll (Level 9) · " + spell.name,
        ["system.activities.-=" + workflow.activity.id]: null,
        ...Object.fromEntries([cast, copy, lost].map((a) => ["system.activities." + a._id, a])),
        ["flags." + cpr + ".activityIdentifiers.mmmCopyInscribedSpell"]: copy._id,
        ["flags." + moduleId + ".inscription"]: uuid
    });
    return true;
}

async function copyScroll(workflow) {
    if (!workflow.mmmCopySucceeded || completed.has(workflow) || workflow.aborted) return;
    completed.add(workflow);
    let spell = await fromUuid(workflow.item.flags[moduleId].inscription);
    if (
        !spell ||
        workflow.actor.items.some((i) => i.type === "spell" && i.system.identifier === spell.system.identifier)
    )
        return;
    let copy = spell.toObject();
    delete copy._id;
    copy.system.sourceClass = "wizard";
    copy.system.prepared = 0;
    await utils().itemUtils.createItems(workflow.actor, [copy]);
}

async function readScroll({workflow}) {
    if (!workflow.item?.flags.dnd5e?.cachedFor) return;
    let item = workflow.item.system.linkedActivity?.item;
    if (idOf(item) !== "spellScrollLevel9SpellName") return;
    let session = promptSession(workflow.actor);
    let choice = await buttons(session, item.name, "Can you read and cast this spell?", [
        ["On my spell list and within my normal casting level", "read"],
        ["On my spell list, above my normal casting level", "check"],
        ["Cannot read or cancel", "stop"]
    ]);
    if (choice === "read") return;
    if (choice !== "check") return false;
    let abilities = Object.keys(CONFIG.DND5E.abilities);
    let ability = await buttons(
        session,
        item.name,
        "Choose your spellcasting ability.",
        abilities.map((a) => [a.toUpperCase(), a])
    );
    if (!abilities.includes(ability)) return false;
    let [roll] = (await workflow.actor.rollAbilityCheck({ability, target: 19})) ?? [];
    if (!roll) return false;
    if (roll.total >= 19) return;
    await MidiQOL.completeActivityUse(
        item.system.activities.get("LoseBoundScroll9"),
        {midiOptions: {ignoreUserTargets: true}},
        {configure: false}
    );
    return false;
}

Hooks.on("midi-qol.preItemRollV2", readScroll);

registerItemMacros({
    identifier: "mmmLegendarySpellScrollLevel9SpellName",
    name: "Spell Scroll (Level 9)(Spell Name)",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: ({workflow}) => bindScroll(workflow)},
            {pass: "rollFinished", priority: 50, macro: ({workflow}) => copyScroll(workflow), activities: ["mmmCopyInscribedSpell"]}
        ]
    }
});
