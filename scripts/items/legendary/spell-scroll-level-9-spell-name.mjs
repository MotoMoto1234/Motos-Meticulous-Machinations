import {registerMedkitRule, keepBoundActivities} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {inscribeSpell, getInscribedSpell, inscribedCast} from "../../lib/utilities/inscription.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {action, warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {identifier, moduleId} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";

async function bindScroll({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (workflow.activity.name === "Copy into Spellbook") {
        if (!workflow.actor.items.some((i) => i.type === "class" && i.system.identifier === "wizard"))
            return warn("A wizard must copy the scroll.");
        let [roll] = (await workflow.actor.rollSkill({skill: "arc", ability: "int", target: 19})) ?? [];
        if (!roll) return true;
        let spell = await getInscribedSpell(item.flags[moduleId].inscription, 9);
        if (!spell) return true;
        workflow.mmmCopySource = roll.total >= 19 ? spell : null;
        return;
    }
    return inscribeSpell(workflow, 9, "6b8d5fb237b3279b", "ReadBoundScroll9", spellPatch);
}

function spellPatch(spell) {
    let cast = inscribedCast("ReadBoundScroll9", spell, 11, 19);
    let copy = action("CopyBoundScroll9", "Copy into Spellbook");
    let lost = action("LoseBoundScroll9", "Failed Casting Check");
    lost.midiProperties = {automationOnly: true};
    for (let a of [copy, lost])
        a.consumption = {targets: [{type: "itemUses", target: "", value: "1"}], spellSlot: false};
    return {
        ...Object.fromEntries([cast, copy, lost].map((a) => ["system.activities." + a._id, a])),
        "flags.chris-premades.activityIdentifiers.mmmCopyInscribedSpell": copy._id,
        ["flags." + moduleId + ".inscription"]: spell.uuid
    };
}

async function copyScroll({workflow}) {
    let spell = workflow.mmmCopySource;
    delete workflow.mmmCopySource;
    if (workflow.aborted || !spell) return;
    if (workflow.actor.items.some(i => i.type === "spell" && i.system.identifier === spell.system.identifier)) return;
    let copy = spell.toObject();
    delete copy._id;
    copy.system.sourceClass = "wizard";
    copy.system.prepared = 0;
    await chrisPremades.utils.itemUtils.createItems(workflow.actor, [copy]);
}

async function readScroll({workflow}) {
    if (!workflow.item?.flags.dnd5e?.cachedFor) return;
    let item = workflow.item.system.linkedActivity?.item;
    if (identifier(item) !== "spellScrollLevel9SpellName") return;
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
    name: "Spell Scroll (Level 9)",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: bindScroll},
            {pass: "rollFinished", priority: 50, macro: copyScroll, activities: ["mmmCopyInscribedSpell"]}
        ]
    }
});

registerMedkitRule("spellScrollLevel9SpellName", ["inscription"], (item, changes, state) => {
    if (!state.inscription) return;
    keepBoundActivities(item, changes, "6b8d5fb237b3279b", "ReadBoundScroll9", {extraIds: ["CopyBoundScroll9", "LoseBoundScroll9"]});
    if (changes.system.activities?.CopyBoundScroll9)
        (changes.flags["chris-premades"].activityIdentifiers ??= {}).mmmCopyInscribedSpell = "CopyBoundScroll9";
});
