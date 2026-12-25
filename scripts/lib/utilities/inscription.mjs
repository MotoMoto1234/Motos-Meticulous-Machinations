import {keepBoundActivities, registerMedkitRule} from "./medkit.mjs?mmm=4f20b322f76d35425579";
import {moduleId as mod} from "./item.mjs?mmm=4f20b322f76d35425579";
import {owned, pick} from "./activity.mjs?mmm=4f20b322f76d35425579";
import {ask, promptSession} from "./prompts.mjs?mmm=4f20b322f76d35425579";
import {checkBrowserSource} from "./spell-browser.mjs?mmm=4f20b322f76d35425579";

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

let randomId = "RandomInscribe01";
let binding = new WeakSet();

Hooks.on("midi-qol.itemUseActivitySelect", ({item, activities}) => {
    if (!game.user.isGM || !item.actor) return;
    let activity = item.system.activities.get(randomId);
    if (!activity?.midiProperties?.automationOnly || activity.canUse === false || activity.inProgress) return;
    if (activities.some(choice => choice.id === randomId)) return;
    let choice = {id: randomId, name: activity.name, img: activity.img, sort: activity.sort};
    let state = item.flags[mod];
    if (state?.inscribed || state?.inscription) activities.push(choice);
    else activities.unshift(choice);
});

async function randomSpell(item, level, castId, valid) {
    let pack = spellPack();
    if (!pack) return;
    let index;
    try { index = await pack.getIndex({fields: ["system.level"]}); }
    catch {
        ui.notifications.warn("Could not read CPR’s Spell Compendium " + pack.collection + ".");
        return;
    }
    let pool = index.filter(entry => entry.type === "spell" && entry.system?.level === level);
    let rank = level ? "Level " + level : "Cantrip";
    if (!pool.length) {
        ui.notifications.warn("No eligible spells in CPR’s Spell Compendium " + pack.collection + " for level " + level + ".");
        return;
    }
    let current = item.system.activities.get(castId);
    let stack = item.system.quantity > 1 ? "<p>Approval separates one item and inscribes only that copy.</p>" : "";
    let escape = foundry.utils.escapeHTML;
    let previous = current?.spell.uuid;
    while (valid()) {
        let choices = previous && pool.length > 1 ? pool.filter(entry => pack.getUuid(entry._id) !== previous) : pool;
        let candidate = choices[Math.floor(CONFIG.Dice.randomUniform() * choices.length)];
        let uuid = pack.getUuid(candidate._id);
        let spell = await getInscribedSpell(uuid, level);
        if (!spell || !valid()) return;
        let result = await foundry.applications.api.DialogV2.wait({
            window: {title: "Random Inscribed Spell"}, classes: ["mmm-inscription"], modal: false, rejectClose: false,
            position: {width: 450},
            content: `<section class="mmm-scribe" style="overflow-wrap:anywhere">
                <header><i class="fa-solid fa-feather-pointed"></i><div>
                <small>${rank} · GM only</small><h2>${escape(spell.name)}</h2></div></header>
                <p>${escape(item.name)} · ${escape(item.actor.name)}</p>
                ${current ? `<p>Approval replaces <strong>${escape(current.name)}</strong>.</p>` : ""}
                ${stack}
                ${pool.length === 1 ? "<p>This is the only eligible spell.</p>" : ""}
                </section>`,
            buttons: [
                {action: "use", label: "Approve", icon: "fa-solid fa-check"},
                {action: "reroll", label: "Reroll", icon: "fa-solid fa-dice", disabled: pool.length === 1},
                {action: "cancel", label: "Cancel", default: true}
            ]
        });
        if (!valid() || !["use", "reroll"].includes(result)) return;
        if (chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium") !== pack.collection) {
            ui.notifications.warn("CPR’s Spell Compendium changed. Roll again.");
            return;
        }
        if (result === "use") return getInscribedSpell(uuid, level);
        previous = uuid;
    }
}

async function splitInscription(item, patch, valid) {
    let copy;
    try {
        copy = await item.clone({...patch, "system.quantity": 1}, {save: true});
        if (copy && valid() && await item.update({"system.quantity": item.system.quantity - 1})) return;
    } catch (error) {
        console.error("MMM could not split the inscription.", error);
    }
    if (copy) {
        try {
            if (!await copy.delete()) throw new Error("The copy could not be removed.");
        } catch (error) {
            console.error("MMM could not remove the duplicate inscription.", error);
            ui.notifications.error("Check the inventory for an extra copy of " + item.name + ".");
            return;
        }
    }
    ui.notifications.warn("Could not split " + item.name + ". Check the stack and try again.");
}

function inscribedName(item, castId, spell) {
    let name = item.name;
    let current = item.system.activities.get(castId)?.name;
    if (current?.startsWith("Cast ")) {
        let suffix = " · " + current.slice(5);
        if (name.endsWith(suffix)) name = name.slice(0, -suffix.length);
    }
    let suffix = " · " + spell.name;
    return name.endsWith(suffix) ? name : name + suffix;
}

export async function inscribeSpell(workflow, level, chooserId, castId, buildPatch) {
    let id = workflow.activity.id;
    let random = id === randomId;
    if (!random && id !== chooserId) return;
    let item = owned(workflow);
    if (!item || binding.has(item) || (random && !game.user.isGM)) return true;
    let quantity = item.system.quantity;
    if (quantity < 1) return true;
    let modified = item._stats?.modifiedTime;
    let valid = () => !workflow.aborted && owned(workflow) === item && item._stats?.modifiedTime === modified &&
        item.system.quantity === quantity && item.system.activities.get(id) && (!random || game.user.isGM);
    if (!valid()) return true;
    binding.add(item);
    try {
        let spell = random ? await randomSpell(item, level, castId, valid) :
            await chooseScrollSpell(promptSession(workflow.actor, valid), item.name, level);
        if (!spell || !valid()) return true;
        let patch = buildPatch(spell, item);
        patch.name = inscribedName(item, castId, spell);
        if (item.system.activities.get(chooserId)) patch["system.activities.-=" + chooserId] = null;
        if (quantity > 1) await splitInscription(item, patch, valid);
        else await item.update(patch);
    } finally { binding.delete(item); }
    return true;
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

    if (w.activity.id !== "CastCommonSpell1") {
        return inscribeSpell(w, r.level, chooserId, "CastCommonSpell1", (spell, item) => spellPatch(item, spell, r));
    }
    if (
        w.item.system.type.value === "scroll" &&
        (await pick(w, "Is this spell on your class spell list?", [
            ["On my list", "yes"],
            ["Cancel", "no"]
        ])) !== "yes"
    )
        return true;
}

function spellPatch(item, spell, r) {
    let links = item.flags["chris-premades"].castActivities ?? [];
    let cast = inscribedCast("CastCommonSpell1", spell, r.attack ?? 5, r.dc ?? 13);
    return {
        ["system.activities." + cast._id]: cast,
        ["flags.chris-premades.castActivities"]: [...links.filter(link => link.activityId !== cast._id), {name: spell.name, activityId: cast._id}],
        ["flags." + mod + ".inscribed"]: spell.uuid
    };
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
