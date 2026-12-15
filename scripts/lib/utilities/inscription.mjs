import {keepBoundActivities, registerMedkitRule} from "./medkit.mjs?mmm=809d70322e7e450942f5";
import {moduleId as mod} from "./item.mjs?mmm=809d70322e7e450942f5";
import {owned, pick} from "./activity.mjs?mmm=809d70322e7e450942f5";
import {ask, promptSession} from "./prompts.mjs?mmm=809d70322e7e450942f5";
import {checkBrowserSource} from "./spell-browser.mjs?mmm=809d70322e7e450942f5";

function spellPack() {
    let collection = chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium");
    let pack = game.packs.get(collection);
    if (pack?.documentName === "Item" && pack.visible) return pack;
    ui.notifications.warn("Choose an accessible Item pack in CPR’s Spell Compendium setting.");
}

export async function getInscribedSpell(uuid, min, max = min) {
    let pack = spellPack();
    if (!pack) return;
    let id = typeof uuid === "string" && uuid.split(".").at(-1);
    if (id && pack.getUuid(id) === uuid) {
        let spell;
        try { spell = await pack.getDocument(id); }
        catch { ui.notifications.warn("Could not read the inscribed spell from " + pack.collection + ". Check pack access."); return; }
        if (spell?.type === "spell" && Number.isInteger(spell.system.level) &&
            spell.system.level >= min && spell.system.level <= max && spellPack() === pack) return spell;
    }
    ui.notifications.warn("The inscribed spell is unavailable at this level in CPR’s configured Spell Compendium.");
}

export async function chooseScrollSpell(session, title, min, max = min) {
    let pack = spellPack();
    if (!pack || !checkBrowserSource(pack)) return;
    let uuid = await ask(session, {title, spellBrowser: {collection: pack.collection, min, max}});
    if (!uuid) return;
    if (chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium") !== pack.collection) {
        ui.notifications.warn("CPR’s Spell Compendium changed. Choose the spell again.");
        return;
    }
    let spell = await getInscribedSpell(uuid, min, max);
    if (spell && checkBrowserSource(pack)) return spell;
}

export async function chooseInscribedSpell(workflow, level) {
    let session = promptSession(workflow.actor, () => !workflow.aborted);
    let spell = await chooseScrollSpell(session, workflow.item.name, level);
    if (!workflow.aborted) return spell;
}

export function inscribedCast(id, spell, attack, save) {
    return {
        _id: id, name: "Cast " + spell.name, type: "cast",
        activation: {override: false}, target: {override: false}, range: {override: false}, duration: {override: false},
        spell: {uuid: spell.uuid, level: spell.system.level, properties: ["material"], spellbook: true,
            challenge: {attack, save, override: true}},
        consumption: {targets: [{type: "itemUses", target: "", value: "1"}], spellSlot: false}
    };
}

async function prepareInscribe({workflow: w}, chooserId) {
    let r = w.item.flags[mod].inscriptionRules;

    if (w.activity.id === chooserId) return bindSpell(w, r);
    if (w.activity.id !== "CastCommonSpell1") return;
    if (
        w.item.system.type.value === "scroll" &&
        (await pick(w, "Is this spell on your class spell list?", [
            ["On my list", "yes"],
            ["Cancel", "no"]
        ])) !== "yes"
    )
        return true;
}

async function bindSpell(w, r) {
    let spell = await chooseInscribedSpell(w, r.level);
    let item = owned(w);
    if (!spell || !item?.system.activities.get(w.activity.id)) return true;
    let cast = inscribedCast("CastCommonSpell1", spell, r.attack ?? 5, r.dc ?? 13);
    await item.update({
        ["system.activities.-=" + w.activity.id]: null,
        ["system.activities." + cast._id]: cast,
        ["flags.chris-premades.castActivities"]: [{name: spell.name, activityId: cast._id}],
        ["flags." + mod + ".inscribed"]: spell.uuid
    });
    return true;
}

export function registerInscription(identifier, chooserId) {
    registerMedkitRule(identifier, ["inscribed"], (item, changes, state) => {
        if (!state.inscribed) return;
        let cast = keepBoundActivities(item, changes, chooserId, "CastCommonSpell1");
        let link = item.flags["chris-premades"]?.castActivities?.find(entry => entry.activityId === "CastCommonSpell1");
        if (cast && link) {
            let flags = changes.flags["chris-premades"];
            flags.castActivities = [...(flags.castActivities ?? []).filter(entry => entry.activityId !== link.activityId), link];
        }
    });
    return context => prepareInscribe(context, chooserId);
}
