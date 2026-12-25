import {moduleId} from "../metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {showSpellBrowser, checkBrowserSource} from "../../../lib/utilities/spell-browser.mjs?mmm=4f20b322f76d35425579";
import {getInscribedSpell, inscribedCast} from "../../../lib/utilities/inscription.mjs?mmm=4f20b322f76d35425579";
import {extendedRange} from "../distant-spell.mjs?mmm=4f20b322f76d35425579";
import {durationPlan} from "../extended-spell.mjs?mmm=4f20b322f76d35425579";
import {hasDelayedSave} from "../heightened-spell.mjs?mmm=4f20b322f76d35425579";
import {targetScaling} from "../twinned-spell.mjs?mmm=4f20b322f76d35425579";
import {castingElements} from "../transmuted-damage.mjs?mmm=4f20b322f76d35425579";

let days = [1, 1, 3, 5, 10, 25, 40, 50, 60, 120];
let gold = [15, 25, 100, 150, 1000, 1500, 10000, 12500, 15000, 50000];
let coins = [["pp", 1000], ["gp", 100], ["ep", 50], ["sp", 10], ["cp", 1]];

export function payment(currency, level) {
    let due = gold[level] * 50;
    let wallet = Object.fromEntries(coins.map(([key]) => [key, currency[key] ?? 0]));
    for (let [key, value] of coins.slice(1)) {
        let count = Math.min(wallet[key], Math.floor(due / value));
        wallet[key] -= count;
        due -= count * value;
    }
    if (due > 0) {
        for (let [key, value] of coins.toReversed()) {
            let count = Math.min(wallet[key], Math.ceil(due / value));
            wallet[key] -= count;
            due -= count * value;
            if (due <= 0) break;
        }
    }
    if (due > 0) return;
    for (let [key, value] of coins) {
        if (key === "ep") continue;
        let count = Math.floor(-due / value);
        wallet[key] += count;
        due += count * value;
    }
    return wallet;
}

export function prepared(actor, entry, uuid) {
    return actor.itemTypes.spell.find(spell => {
        let data = spell.system;
        if (spell.flags.dnd5e?.cachedFor || data.level !== entry.system.level ||
            (data.level && !data.prepared && !["atwill", "innate"].includes(data.method))) return false;
        if (spell._stats?.compendiumSource === uuid) return true;
        if (data.source?.rules && entry.system.source?.rules && data.source.rules !== entry.system.source.rules) return false;
        return (data.identifier && data.identifier === entry.system.identifier) || spell.name === entry.name;
    });
}

export async function browse(actor, max = 9) {
    let collection = chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium");
    let pack = game.packs.get(collection);
    if (!pack?.visible || pack.documentName !== "Item") {
        ui.notifications.warn("Check player access to CPR’s Spell Compendium.");
        return;
    }
    if (!checkBrowserSource(pack)) return;
    let index = await pack.getIndex({fields: ["system.identifier", "system.level", "system.source.rules"]});
    let allowed = new Set(index.filter(entry => entry.type === "spell" && entry.system.level <= max && prepared(actor, entry, pack.getUuid(entry._id))).map(entry => entry._id));
    if (!allowed.size) {
        ui.notifications.warn("No prepared spells matched CPR’s Spell Compendium.");
        return;
    }
    let result = await showSpellBrowser({title: "Create Spell Scroll · " + actor.name,
        spellBrowser: {collection, min: 0, max, allowed}}, {expired: () => false});
    if (result.status === "answered") return getInscribedSpell(result.response, 0, max);
}

export function slots(actor, level) {
    return Object.entries(actor.system.spells).filter(([key, slot]) =>
        /^(spell[1-9]|pact)$/.test(key) && slot.value > 0 && slot.level >= Math.max(1, level));
}

export function pool(actor) {
    return actor.itemTypes.feat.find(item => item.system.identifier === "sorcery-points");
}

export async function eligible(activity, key) {
    let item = activity.item, level = item.system.level;
    if (activity.isOverTimeFlag || activity.midiProperties?.automationOnly || activity.type === "cast") return false;
    switch (key) {
        case "Careful": return !!(activity.save || activity.otherActivity?.save);
        case "Heightened": return !!(activity.save || activity.otherActivity?.save || await hasDelayedSave(activity));
        case "Seeking": return !!activity.hasAttack;
        case "Empowered": return activity.type !== "heal" && !!(activity.damage?.parts?.length || activity.otherActivity?.damage?.parts?.length);
        case "Distant": return !!extendedRange(activity.range);
        case "Extended": return !!durationPlan(activity);
        case "Quickened": return (activity.effectiveActivationType ?? activity.activation.type) === "action" && Number(activity.activation.value ?? 1) === 1;
        case "Subtle": return ["vocal", "somatic"].some(key => item.system.properties.has(key));
        case "Transmuted": return castingElements(activity).length > 0;
        case "Twinned": {
            if (!level || level >= 9) return false;
            let targets = targetScaling(activity);
            return !!targets && targets.count(level + 1) > targets.count(level);
        }
        default: return false;
    }
}

export async function options(actor, spell) {
    let choices = new Map();
    for (let feat of actor.itemTypes.feat) {
        let key = /^metamagic(\w+)Spell$/.exec(feat.flags?.["chris-premades"]?.info?.identifier)?.[1] ??
            /^metamagic-([a-z]+)-spell$/.exec(feat.system.identifier)?.[1]?.replace(/^./, letter => letter.toUpperCase());
        if (!key) continue;
        for (let activity of spell.system.activities.values()) {
            if (!await eligible(activity, key)) continue;
            choices.set(key, ["Heightened", "Quickened"].includes(key) ? 2 : 1);
            break;
        }
    }
    return choices;
}

export function canEnsorcell(actor) {
    return actor.itemTypes.feat.some(item => item.system.identifier === "unhinged-asservations" ||
        item.flags?.["chris-premades"]?.info?.identifier === "unhingedAsservations");
}

export async function animateScroll(feature, holder, key) {
    try {
        let {itemUtils, actorUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !itemUtils.getConfig(feature, "playAnimation")) return;
        let token = actorUtils.getFirstToken(holder);
        let file = itemUtils.getConfig(feature, key)?.trim();
        let opacity = Math.clamp(Number(itemUtils.getConfig(feature, "animationOpacity")) / 100, 0, 1);
        if (!token || !file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
        let sequence = new Sequence();
        sequence.effect().file(file).atLocation(token).scaleToObject(2).opacity(opacity).duration(2200).fadeOut(450);
        await sequence.play();
    } catch (error) {
        console.warn("Spell Scroll animation unavailable.", error);
    }
}

export async function configure(actor, spell, {apocrypha = false} = {}) {
    let escape = foundry.utils.escapeHTML;
    let level = spell.system.level, points = pool(actor)?.system.uses.value ?? 0;
    let available = !apocrypha || canEnsorcell(actor) ? slots(actor, level) : [];
    let choices = available.length ? await options(actor, spell) : new Map();
    let price = apocrypha ? "Free" : gold[level] / 2 + " GP";
    let time = apocrypha ? "None" : days[level] / 2 + (days[level] === 1 ? " day" : " days");
    let title = apocrypha ? "Arcane Apocrypha" : "Unhinged Asservations";
    let rows = available.map(([key, slot]) => `<option value="${key}">Level ${slot.level}${key === "pact" ? " · Pact" : ""} · ${slot.value} available</option>`).join("");
    let extras = Array.from(choices, ([key, cost]) =>
        `<option value="${key}" ${cost > points ? "disabled" : ""}>${key} Spell · ${cost} SP</option>`).join("");
    let enough = apocrypha || payment(actor.system.currency, level);
    let content = `<section class="mmm-scribe"><header><i class="fa-solid fa-scroll"></i><div><small>Apocalypse Sorcery</small><h2>${escape(spell.name)}</h2></div></header>
        <div class="ledger"><div><small>Scribing cost</small><strong>${price}</strong></div>
        <div><small>Downtime</small><strong>${time}</strong></div><div><small>Sorcery Points</small><strong>${points}</strong></div></div>
        <label>Inscription<select name="slot"><option value="">${apocrypha ? "Temporary scroll" : "Ordinary scroll"}</option>${rows ? '<optgroup label="Ensorcell using a spell slot">' + rows + '</optgroup>' : ""}</select></label>
        <label>Metamagic<select name="meta" disabled><option value="">None</option>${extras}</select></label>
        <p>${rows ? "Ensorcellment lasts until use or your next Long Rest. A higher slot does not raise the spell’s level." : apocrypha && !canEnsorcell(actor) ? "Ensorcellment requires Unhinged Asservations." : "You have no suitable spell slot for ensorcellment."}</p>
        <p>${apocrypha ? "This scroll disintegrates at the end of your next Long Rest, even if you give it away." : "Track downtime and any required spell components separately."}</p>
        <output>${enough ? "" : "Insufficient funds"}</output></section>`;
    return foundry.applications.api.DialogV2.wait({
        window: {title, icon: "fa-solid fa-feather-pointed"},
        classes: ["mmm-inscription"], position: {width: 460}, modal: false, rejectClose: false, content,
        render: (_event, app) => {
            let root = app.element, slot = root.querySelector("[name=slot]"), meta = root.querySelector("[name=meta]");
            let update = () => {
                meta.disabled = !slot.value || !choices.size;
                if (meta.disabled) meta.value = "";
                if (enough) root.querySelector("output").textContent = [price,
                    slot.value && "1 slot", meta.value && choices.get(meta.value) + " Sorcery Points"].filter(Boolean).join("  ·  ");
            };
            root.addEventListener("change", update);
            update();
        },
        buttons: [{action: "cancel", label: "Cancel", callback: () => null},
            {action: "create", label: "Create Spell Scroll", disabled: !enough, callback: (_event, button) => ({
                slot: button.form.elements.slot.value, key: button.form.elements.meta.value
            })}]
    });
}

function scrollData(actor, spell, source, template, choice) {
    let data = template.toObject();
    delete data._id;
    let stats = actor.spellcastingClasses[source.system.sourceClass]?.spellcasting ??
        actor.spellcastingClasses.sorcerer?.spellcasting;
    let cast = inscribedCast("ReadScribedSpell", spell, stats?.attack ?? actor.system.attributes.spell.mod,
        stats?.save ?? actor.system.attributes.spell.dc);
    data.system.activities = {[cast._id]: cast};
    data.system.quantity = 1;
    data.system.uses = {spent: 0, max: "1", autoDestroy: true, recovery: []};
    data.flags["chris-premades"] = {castActivities: [{name: spell.name, activityId: cast._id}]};
    let state = data.flags[moduleId] = {scribedSpell: spell.uuid, level: spell.system.level};
    if (!state.level) state.cantripLevel = actor.system.cantripLevel(source);
    if (choice.slot) {
        state.inscriptionCreator = actor.uuid;
        state.rest = actor.getFlag(moduleId, "inscriptionRest") ?? "";
        state.metamagic = choice.key;
        state.ordinaryName = data.name;
        data.name += " · Ensorcelled" + (choice.key ? " · " + choice.key + " Spell" : "");
    }
    return data;
}

export async function createScroll(feature, uuid, choice, rest) {
    let actor = feature.actor;
    let apocrypha = rest !== undefined;
    let current = () => !apocrypha || (actor.getFlag(moduleId, "inscriptionRest") ?? "") === rest;
    let spell = await getInscribedSpell(uuid, 0, apocrypha ? 5 : 9);
    if (!spell) return;
    let level = spell.system.level;
    let template = await CONFIG.Item.documentClass.createScrollFromSpell(spell, {}, {dialog: false});
    if (!template) return;
    let cost = choice.key ? (await options(actor, spell)).get(choice.key) : 0;
    let source = prepared(actor, spell, spell.uuid);
    let points = pool(actor);
    let currency = apocrypha ? {} : payment(actor.system.currency, level);
    if (apocrypha && (!current() || feature.system.uses.value !== 1 || (choice.slot && !canEnsorcell(actor)))) return;
    if (!actor.isOwner || actor.items.get(feature.id) !== feature || !source || !currency ||
        spell.pack !== chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium") ||
        (choice.slot && !slots(actor, level).some(([slot]) => slot === choice.slot)) ||
        (choice.key && (!choice.slot || !cost || !(points?.system.uses.value >= cost)))) {
        ui.notifications.warn("Scribing requirements changed. Check the spell, funds, slot and Metamagic, then try again.");
        return;
    }
    let data = scrollData(actor, spell, source, template, choice);
    if (apocrypha) {
        let state = data.flags[moduleId];
        state.apocryphaCreator = actor.uuid;
        state.rest = rest;
        data.name += " · Arcane Apocrypha";
    }
    let updates = {}, previous = {};
    for (let [coin, count] of Object.entries(currency)) {
        let before = actor.system.currency[coin] ?? 0;
        if (count === before) continue;
        updates["system.currency." + coin] = count;
        previous["system.currency." + coin] = before;
    }
    if (choice.slot) {
        let path = "system.spells." + choice.slot + ".value";
        previous[path] = actor.system.spells[choice.slot].value;
        updates[path] = previous[path] - 1;
    }
    let spent = points?.system.uses.spent;
    let paid = false, charged = false;
    let activity = apocrypha && feature.system.activities.get("utilityCrSSclNe0");
    let message = {};
    try {
        if (apocrypha) {
            if (!activity || !await activity.consume({consume: {resources: true, spellSlot: false}}, message) ||
                feature.system.uses.spent !== 1) throw new Error("Arcane Apocrypha use could not be spent.");
        }
        if (Object.keys(updates).length) {
            if (Object.entries(previous).some(([path, amount]) => (foundry.utils.getProperty(actor, path) ?? 0) !== amount) ||
                !current() || !await actor.update(updates)) throw new Error("Scribing resources changed.");
            paid = true;
        }
        if (cost) {
            if (actor.items.get(points.id) !== points || points.system.uses.spent !== spent ||
                !await points.update({"system.uses.spent": spent + cost})) throw new Error("Sorcery Points changed.");
            charged = true;
        }
        if (!current() || actor.items.get(feature.id) !== feature) throw new Error("Scribing was interrupted.");
        let [scroll] = await chrisPremades.utils.itemUtils.createItems(actor, [data]);
        if (!scroll) throw new Error("The scroll could not be added.");
    } catch (error) {
        let refunds = [];
        let receipt = message.data?.flags?.dnd5e?.use?.consumed;
        if (activity && receipt && current() && feature.system.uses.spent === 1) refunds.push(activity.refund(receipt));
        if (charged && points.system.uses.spent === spent + cost) refunds.push(points.update({"system.uses.spent": spent}));
        if (paid) {
            let refund = Object.fromEntries(Object.entries(previous).filter(([key]) =>
                foundry.utils.getProperty(actor, key) === updates[key]));
            refunds.push(actor.update(refund));
        }
        await Promise.all(refunds);
        throw error;
    }
    void animateScroll(feature, actor, "inscriptionAnimation");
    return data.name;
}
