import {registerMedkitRule, keepBoundActivities} from "../../../lib/utilities/medkit.mjs?mmm=24370fded662eafe645f";
import {chooseInscribedSpell, getInscribedSpell, inscribedCast} from "../../../lib/utilities/inscription.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let copied = new WeakSet();
let binding = new WeakSet();

export async function chooseSpell({workflow}, level, tattoo) {
    if (workflow.activity.id !== "ChooseRareSpell1") return;
    let spell = await chooseInscribedSpell(workflow, level);
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item?.system.activities.has(workflow.activity.id) || !spell) return true;
    let challenge = level === 4 ? {save: 15, attack: 7} : {save: 17, attack: 9};
    let consume = {targets: [{type: "itemUses", target: "", value: "1"}], spellSlot: false};
    let cast = inscribedCast("CastRareSpell001", spell, challenge.attack, challenge.save);
    let patch = {
        ["system.activities.-=" + workflow.activity.id]: null,
        ["system.activities." + cast._id]: cast,
        ["flags." + moduleId + ".inscription"]: spell.uuid
    };
    if (!tattoo) {
        let utility = {type: "utility", activation: {type: "special", override: true}, target: {affects: {type: "self"}, override: true}, range: {units: "self", override: true}, consumption: consume};
        patch["system.activities.CopyRareScroll01"] = {...utility, _id: "CopyRareScroll01", name: "Copy into Spellbook"};
        patch["system.activities.LoseRareScroll01"] = {...utility, _id: "LoseRareScroll01", name: "Failed Casting Check", midiProperties: {automationOnly: true}};
    }
    if (binding.has(item)) return true;
    binding.add(item);
    try {
        if (item.system.quantity === 1) await item.update(patch);
        else if (item.system.quantity > 1) {
            let data = item.toObject();
            delete data._id;
            data.system.quantity = 1;
            data.system.activities = {[cast._id]: cast};
            for (let id of ["CopyRareScroll01", "LoseRareScroll01"]) {
                if (patch["system.activities." + id]) data.system.activities[id] = patch["system.activities." + id];
            }
            (data.flags[moduleId] ??= {}).inscription = spell.uuid;
            let [bound] = await item.actor.createEmbeddedDocuments("Item", [data]);
            if (bound) {
                try { await item.update({"system.quantity": item.system.quantity - 1}); }
                catch (error) { await bound.delete(); throw error; }
            }
        }
    } finally { binding.delete(item); }
    return true;
}

export async function checkCopy({workflow}, level) {
    if (workflow.activity.id !== "CopyRareScroll01") return;
    if (!workflow.actor.items.some(item => item.type === "class" && item.system.identifier === "wizard")) {
        ui.notifications.warn("A wizard must copy the scroll.");
        return true;
    }
    let allowed = await buttons(promptSession(workflow.actor), workflow.item.name, "Is the inscribed spell a Wizard spell?",
        [["Copy Wizard spell", "yes"], ["Cancel", "no"]]);
    if (allowed !== "yes") return true;
    let [roll] = await workflow.actor.rollSkill({skill: "arc", ability: "int", target: 10 + level}) ?? [];
    if (!roll) return true;
    workflow.mmmCopySource = await getInscribedSpell(workflow.item.flags[moduleId].inscription, level);
    if (!workflow.mmmCopySource) return true;
    workflow.mmmCopyRareSpell = roll.total >= 10 + level;
}

export async function finishCopy({workflow}) {
    if (workflow.aborted || !workflow.mmmCopyRareSpell || copied.has(workflow)) return;
    copied.add(workflow);
    let spell = workflow.mmmCopySource;
    if (!spell || workflow.actor.items.some(item => item.type === "spell" && item.system.identifier === spell.system.identifier)) return;
    let data = spell.toObject();
    delete data._id;
    data.system.sourceClass = "wizard";
    data.system.prepared = 0;
    await chrisPremades.utils.itemUtils.createItems(workflow.actor, [data]);
}

Hooks.on("midi-qol.preItemRollV2", async ({workflow}) => {
    if (!workflow.item?.flags.dnd5e?.cachedFor) return;
    let item = workflow.item.system.linkedActivity?.item;
    let level = item?.flags?.[moduleId]?.rareScrollLevel;
    if (!level || !item.system.activities.has("CastRareSpell001")) return;
    let session = promptSession(workflow.actor);
    let mode = await buttons(session, item.name, "Can you cast this spell from the scroll?", [
        ["On my spell list, within my casting level", "read"],
        ["On my spell list, above my casting level", "check"],
        ["Cannot read or cancel", "cancel"]
    ]);
    if (mode === "read") return;
    if (mode !== "check") return false;
    let entries = Object.entries(CONFIG.DND5E.abilities);
    let ability = await buttons(session, item.name, "Choose your spellcasting ability.", entries.map(([key, value]) => [game.i18n.localize(value.label), key]));
    if (!entries.some(([key]) => key === ability)) return false;
    let [roll] = await workflow.actor.rollAbilityCheck({ability, target: 10 + level}) ?? [];
    if (!roll) return false;
    if (roll.total >= 10 + level) return;
    await MidiQOL.completeActivityUse(item.system.activities.get("LoseRareScroll01"), {midiOptions: {ignoreUserTargets: true}}, {configure: false});
    return false;
});

for (let identifier of ["spellScrollLevel4SpellName", "spellScrollLevel5SpellName", "spellwroughtTattoo4thLevel", "spellwroughtTattoo5thLevel"]) {
    registerMedkitRule(identifier, ["inscription"], (item, changes, state) => {
        if (state.inscription) keepBoundActivities(item, changes, "ChooseRareSpell1", "CastRareSpell001", {extraIds: ["CopyRareScroll01", "LoseRareScroll01"]});
    });
}
