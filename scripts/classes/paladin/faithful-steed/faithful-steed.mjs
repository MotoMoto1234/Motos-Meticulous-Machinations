import {withinFeet, feetLabel} from "../../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {changedFields, updateChanged, copyCompanionOptions, itemBy, linkedTokens, localToken, setDefeated, updateLinkedTokens, linkCompanion, bondedPair, withLock, keepCompanionOptions} from "../../shared/permanent-companions.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let bondKey = "faithfulSteedBond";
export let bondPath = "flags.world." + bondKey;
export let forms = {
    celestial: {damage: "radiant", power: "faithfulSteedHealingTouch", label: "Celestial", ability: "Healing Touch"},
    fey: {damage: "psychic", power: "faithfulSteedFeyStep", label: "Fey", ability: "Fey Step"},
    fiend: {damage: "necrotic", power: "faithfulSteedFellGlare", label: "Fiend", ability: "Fell Glare"}
};
let findSteedId = "faithfulSteedSpell";
export let findSteedActivity = "faithfulSteedUse";
export let bondIdentifier = "faithfulSteed";
export let state = subject => subject?.flags?.world?.[bondKey] ?? {};
export let health = subject => subject?.system?.attributes?.hp;
export let active = mount => state(mount).manifested && health(mount)?.value > 0;
export let string = value => foundry.utils.escapeHTML(String(value ?? ""));
let gmId = () => game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.gmID();
let playerId = subject => chrisPremades.utils.socketUtils.firstOwner(subject, true) || gmId();
let dead = subject => subject?.statuses.has("dead") || (health(subject)?.value === 0 && subject.system.attributes.death?.failure >= 3);
export let riderIds = steedDoc => steedDoc.flags.Rideable?.RidersFlag ?? [];
export let rideable = () => game.modules.get("Rideable")?.active && game.Rideable;

export function panel(title, body) {
    return `<style>
    .application:has(.faithful-steed-dialog){width:min(500px,calc(100vw - 32px))!important;min-width:0!important;max-height:90vh}
    .application:has(.faithful-steed-dialog) .window-content{min-width:0;overflow:auto}
    .application:has(.faithful-steed-dialog) button{white-space:normal;overflow-wrap:anywhere;min-height:39px}
    </style><section class="faithful-steed-dialog" style="border:1px solid #c6a477;background:linear-gradient(145deg,#3d2d26,#201b2c);border-radius:14px;padding:17px;color:#f4ead8;line-height:1.5"><h2 style="border:0;color:#eccc94;margin:0 0 10px">${title}</h2>${body}</section>`;
}

function choose(subject, title, body, buttons, userId = playerId(subject)) {
    return chrisPremades.utils.dialogUtils.buttonDialog("Faithful Steed - " + title, panel(title, body), buttons, {userId});
}

export function pendingNotice(title, subject, token, body, gmOnly = false) {
    return ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({actor: subject, token}),
        content: panel(title, body),
        whisper: gmOnly && gmId() ? [gmId()] : []
    });
}

export let pair = actor => bondedPair(actor, state, "paladin", "steed");

function getOwnedSpell(paladin) {
    return paladin.items.find(candidate => candidate.type === "spell" &&
        (candidate.system.identifier === "find-steed" || /^find steed$/i.test(candidate.name)) &&
        candidate.system.source.rules === "2024");
}

async function prepareOwnedSpell(paladin) {
    let item = getOwnedSpell(paladin);
    if (item && itemBy(paladin, findSteedId)?.id === item.id && item.system.prepared === 2) return item;
    let spell = (await game.packs.get("motos-meticulous-machinations.machinations-spells")?.getDocument("kA1QuR412qiDzNB4"))?.toObject();
    if (!spell) return ui.notifications.warn("The persistent Find Steed spell is unavailable.");
    delete spell._id;
    delete spell.folder;
    delete spell._stats;
    if (!item) return (await chrisPremades.utils.genericUtils.createEmbeddedDocuments(paladin, "Item", [spell]))?.[0];
    copyCompanionOptions(item, spell.flags["chris-premades"]);
    await chrisPremades.utils.genericUtils.update(item, {
        "system.prepared": 2,
        "system.method": "spell",
        "system.sourceClass": "paladin",
        "system.==activities": spell.system.activities,
        "flags.==chris-premades": spell.flags["chris-premades"],
        "flags.midi-qol.-=onUseMacroName": null
    });
    return item;
}

function spellStats(paladin) {
    let info = paladin.classes?.paladin?.spellcasting;
    let ability = paladin.system.abilities[info?.ability || "cha"];
    let prof = Number(paladin.system.attributes.prof) || 2;
    let bonuses = paladin.system.bonuses?.msak;
    let formula = String(bonuses?.attack || "0");
    let bonus = Number(formula);
    if (!Number.isFinite(bonus)) {
        try {
            let roll = new Roll(formula, paladin.getRollData());
            bonus = roll.isDeterministic ? roll.evaluateSync().total : 0;
        } catch {
            bonus = 0;
        }
    }
    return {prof, attack: Number(ability?.mod ?? 0) + prof + bonus, dc: Number(info?.save ?? ability?.dc ?? (8 + Number(ability?.mod ?? 0) + prof))};
}

export async function syncProfile(paladin, steed, {form = state(steed).form, level = state(steed).level, summoned = false} = {}) {
    if (!Object.hasOwn(forms, form)) form = "fey";
    let profile = forms[form];
    level = Math.max(2, Math.min(9, Number(level) || 2));
    let stats = spellStats(paladin);
    let maximum = 5 + 10 * level;
    let hp = health(steed);
    let data = {
        [bondPath + ".form"]: form,
        [bondPath + ".level"]: level,
        "system.details.type.value": form,
        "system.attributes.ac.flat": 10 + level,
        "system.attributes.hp.max": maximum,
        "system.attributes.hp.formula": level + "d10 + " + (5 + 2 * level),
        "system.attributes.hp.value": summoned ? maximum : Math.min(hp.value, maximum),
        "system.attributes.movement.fly": level >= 4 ? "60" : "0",
        "prototypeToken.actorLink": true,
        "prototypeToken.flags.Rideable.issetRideableFlag": true,
        "prototypeToken.flags.Rideable.MaxRiderFlag": 1
    };
    if (summoned) Object.assign(data, {
        [bondPath + ".manifested"]: true,
        "system.attributes.hp.temp": 0,
        "system.attributes.hp.tempmax": null,
        "system.attributes.hd.spent": 0,
        "system.attributes.death.success": 0,
        "system.attributes.death.failure": 0
    });
    let updates = [];
    let features = new Map(steed.items.map(item => [item.flags["chris-premades"]?.info?.identifier, item]));
    let slam = features.get("faithfulSteedSlam");
    let touch = features.get(forms.celestial.power);
    let glare = features.get(forms.fiend.power);
    if (slam) {
        let parts = slam.toObject().system.activities.attackOtSlaction.damage.parts;
        Object.assign(parts[0], {bonus: String(level), types: [profile.damage]});
        updates.push({_id: slam.id, "system.activities.attackOtSlaction.attack.bonus": String(stats.attack),
            "system.activities.attackOtSlaction.damage.parts": parts});
    }
    if (touch) updates.push({_id: touch.id, "system.activities.steedHealTouch01.healing.bonus": String(level)});
    if (glare) updates.push({_id: glare.id, "system.activities.steedFellGlare01.save.dc.formula": String(stats.dc)});
    if (summoned) for (let option of Object.values(forms)) {
        let ability = features.get(option.power);
        if (!ability) continue;
        let update = updates.find(entry => entry._id === ability.id);
        if (update) update["system.uses.spent"] = 0;
        else updates.push({_id: ability.id, "system.uses.spent": 0});
    }
    let profEffect = steed.effects.find(effect => effect.flags.world?.faithfulSteedProficiency);
    let changes = [{key: "system.attributes.prof", mode: 5, value: String(stats.prof), priority: 50}];
    if (!profEffect) await chrisPremades.utils.genericUtils.createEmbeddedDocuments(steed, "ActiveEffect", [{
        name: "Faithful Steed Proficiency", img: "icons/svg/upgrade.svg", transfer: false, changes,
        flags: {world: {faithfulSteedProficiency: true}}
    }]);
    else if (profEffect.changes[0]?.value !== String(stats.prof)) await chrisPremades.utils.genericUtils.update(profEffect, {changes});
    await updateChanged(steed, data);
    updates = updates.map(({_id, ...values}) => {
        let diff = changedFields(steed.items.get(_id), values);
        return Object.keys(diff).length ? {_id, ...diff} : null;
    }).filter(Boolean);
    if (updates.length) await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(steed, "Item", updates);
}

export async function chooseForm(paladin, steed, title) {
    let current = forms[state(steed).form]?.label ?? "Fey";
    return choose(paladin, title,
        `<p>Choose the form for <strong>${string(steed.name)}</strong>. Its current form is <strong>${current}</strong>.</p><p>The form changes its creature type, Slam damage, and available special ability.</p>`,
        Object.entries(forms).map(([key, form]) => [form.label + " (" + form.ability + ")", key]).concat([["Cancel", "cancel"]]));
}

async function bind(paladin) {
    if (paladin.isToken) return ui.notifications.warn("Bind from a sidebar Paladin or a linked Paladin token.");
    let prior = state(paladin).steedUuid && await fromUuid(state(paladin).steedUuid);
    let choices = game.actors.filter(candidate => candidate.type === "npc" && state(candidate).role === "steed" &&
        (!state(candidate).paladinUuid || state(candidate).paladinUuid === paladin.uuid) && (!prior || candidate.uuid === prior.uuid));
    if (!choices.length) return ui.notifications.warn("Import the automated Otherworldly Steed actor before binding.");
    let steed = await chrisPremades.utils.dialogUtils.selectDocumentDialog("Bind Permanent Steed",
        panel("One Rider, One Steed", "<p>Choose the sidebar actor to carry the same bond, inventory and HP between scenes. Cast Find Steed afterward to summon it.</p>"),
        choices, {userId: playerId(paladin)});
    if (!steed) return;
    await withLock(steed.uuid, async () => {
        if (state(steed).paladinUuid && state(steed).paladinUuid !== paladin.uuid) return;
        let paladinBond = state(paladin);
        if (paladinBond.role === "paladin" && paladinBond.steedUuid === steed.uuid && state(steed).paladinUuid === paladin.uuid) {
            await prepareOwnedSpell(paladin);
            ui.notifications.info(steed.name + " is already bound to " + paladin.name + ".");
            return;
        }
        await linkCompanion(paladin, steed, {[bondPath + ".paladinUuid"]: paladin.uuid});
        await chrisPremades.utils.genericUtils.update(paladin, {[bondPath]: {role: "paladin", steedUuid: steed.uuid}});
        await prepareOwnedSpell(paladin);
        await syncProfile(paladin, steed);
        ui.notifications.info(steed.name + " is bound to " + paladin.name + ".");
    });
}

async function showOnScene(steed, scene) {
    let updates = linkedTokens(steed, scene).filter(doc => doc.hidden && state(doc).hiddenByBond)
        .map(doc => ({_id: doc.id, hidden: false, [bondPath + ".hiddenByBond"]: false}));
    if (updates.length) await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(scene, "Token", updates);
}

export async function setInitiative(paladin, steed, scene, {add = false} = {}) {
    let combat = game.combat;
    if (!scene || combat?.scene?.id !== scene.id) return;
    let paladinTurn = combat.combatants.find(entry => entry.actor?.uuid === paladin.uuid);
    if (!paladinTurn || paladinTurn.initiative === null) return;
    let doc = linkedTokens(steed, scene).find(entry => !entry.hidden);
    if (!doc) return;
    let turn = combat.combatants.find(entry => entry.tokenId === doc.id);
    if (!turn && add) [turn] = await chrisPremades.utils.genericUtils.createEmbeddedDocuments(combat, "Combatant", [{tokenId: doc.id, actorId: steed.id, sceneId: scene.id, initiative: paladinTurn.initiative}]);
    if (turn && (turn.initiative !== paladinTurn.initiative || turn.defeated)) {
        await chrisPremades.utils.genericUtils.update(turn, {initiative: paladinTurn.initiative, defeated: false});
    }
}

async function refresh(paladin, paladinToken) {
    let {steed} = await pair(paladin);
    if (!steed) return ui.notifications.warn("Use Bind Permanent Steed first.");
    await dismissWhenNeeded(paladin);
    let form = await chooseForm(paladin, steed, "Refresh the Bond");
    if (!Object.hasOwn(forms, form)) return;
    await withLock(steed.uuid, async () => {
        await prepareOwnedSpell(paladin);
        await syncProfile(paladin, steed, {form});
        if (active(steed) && paladinToken?.document.parent) {
            await showOnScene(steed, paladinToken.document.parent);
            await setInitiative(paladin, steed, paladinToken.document.parent);
        }
        ui.notifications.info(steed.name + " is refreshed in " + forms[form].label + " form.");
    });
}

export function destination(point, doc, ignoredIds, radius, origin) {
    let dimensions = canvas.dimensions;
    let size = canvas.grid.size;
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return;
    let width = doc.width * size;
    let height = doc.height * size;
    let corner = canvas.grid.getSnappedPoint({x: point.x - width / 2, y: point.y - height / 2}, {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
    let center = {x: corner.x + width / 2, y: corner.y + height / 2};
    let distance = canvas.grid.measurePath([origin, center]).distance;
    let sceneRect = dimensions.sceneRect;
    if (!withinFeet(distance, radius + 0.01, canvas.scene) || corner.x < sceneRect.x || corner.y < sceneRect.y ||
        corner.x + width > sceneRect.x + sceneRect.width || corner.y + height > sceneRect.y + sceneRect.height) return;
    if (canvas.tokens.placeables.some(candidate => !ignoredIds.has(candidate.id) &&
        Math.abs(candidate.document.elevation - doc.elevation) < 0.01 &&
        corner.x < candidate.x + candidate.w && corner.x + width > candidate.x &&
        corner.y < candidate.y + candidate.h && corner.y + height > candidate.y)) return;
    return {x: corner.x, y: corner.y, elevation: doc.elevation};
}

export async function pickPosition(token, doc, ignoredIds, radius, icon, label) {
    if (!canvas.ready || token.document.parent.id !== canvas.scene.id) {
        ui.notifications.warn("Open the scene containing the acting token first.");
        return;
    }
    let point = await chrisPremades.Crosshairs.showCrosshairs({size: doc.width, icon, label: label + " · " + feetLabel(radius, canvas.scene)});
    if (point?.cancelled) return;
    let position = destination(point, doc, ignoredIds, radius, token.center);
    if (!position) ui.notifications.warn("Choose an unoccupied space within " + feetLabel(radius, canvas.scene) + ".");
    return position;
}

export async function animate(item, token, field) {
    if (!token?.object && !token?.document) return;
    if (!game.modules.get("sequencer")?.active || !chrisPremades.utils.itemUtils.getConfig(item, "playAnimation")) return;
    let file = chrisPremades.utils.itemUtils.getConfig(item, field);
    try {
        if (!file || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
        await new Sequence().effect().file(file).atLocation(token.object ?? token).scaleToObject(1.5).play();
    } catch (error) {
        console.warn("Faithful Steed animation", error);
    }
}

async function dismissWhenNeeded(subject) {
    let binding = state(subject);
    if (binding.role !== "steed" && binding.role !== "paladin") return;
    let {paladin, steed} = await pair(subject);
    if (!steed || !state(steed).manifested || (health(steed).value > 0 && !dead(paladin))) return;
    await withLock(steed.uuid, async () => {
        if (!state(steed).manifested || (health(steed).value > 0 && !dead(paladin))) return;
        await chrisPremades.utils.genericUtils.update(steed, {[bondPath + ".manifested"]: false});
        await updateLinkedTokens(steed, doc => {
            if (riderIds(doc).length && rideable()) game.Rideable.UnMountallRiders(doc);
            if (!doc.hidden) return {hidden: true, [bondPath + ".hiddenByBond"]: true};
        });
        await setDefeated(steed, true);
        if (steed.items.some(item => item.system.equipped || item.system.quantity)) {
            await pendingNotice("The Steed Vanishes", steed, null, "<p>The steed's carried equipment is left at the location it vanished. Move any carried items to the scene manually.</p>", true);
        }
    });
}

async function toggleMount(paladin, token) {
    let {steed} = await pair(paladin);
    let mount = steed && token?.document && localToken(steed, token.document.parent);
    if (!mount || !active(steed)) return ui.notifications.warn("Your living steed and Paladin must be on the same scene.");
    if (!rideable()) return ui.notifications.warn("Enable Rideable to use Mount / Dismount.");
    let riding = riderIds(mount.document).includes(token.id);
    let reach = () => {
        let distance = chrisPremades.utils.tokenUtils.getDistance(token, mount);
        return withinFeet(distance, 5);
    };
    if (!riding && (chrisPremades.utils.actorUtils.getSize(steed) <= chrisPremades.utils.actorUtils.getSize(paladin) || !reach())) {
        return ui.notifications.warn(`You must be within ${feetLabel(5)} of a steed at least one size larger.`);
    }
    let action = riding ? "Dismount" : "Mount";
    let selection = await choose(paladin, action + " Your Steed",
        `<p>${action} <strong>${string(steed.name)}</strong> using Rideable. Apply the normal mounting movement cost at the table.</p>`,
        [[action, "yes"], ["Cancel", "cancel"]]);
    if (selection !== "yes" || !active(steed)) return;
    if (riding) game.Rideable.UnMount([token.document]);
    else if (reach()) game.Rideable.Mount([token.document], mount.document, {});
    await setInitiative(paladin, steed, token.document.parent);
}

async function freeCast(workflow) {
    let held = itemBy(workflow.actor, findSteedId);
    let activity = held?.system.activities.get(findSteedActivity);
    if (!activity) return ui.notifications.warn("Use Bind Permanent Steed or Refresh Bond to prepare the persistent Find Steed spell.");
    if (!(workflow.item.system.uses.value > 0)) return ui.notifications.warn("The free Find Steed cast returns on a Long Rest.");
    await MidiQOL.completeActivityUse(activity, {consume: {spellSlot: false, resources: false},
        midiOptions: {workflowOptions: {faithfulSteedFree: true, targetConfirmation: "none"}}}, {configure: false});
}

let controls = new WeakSet();

export async function featureUse({workflow}) {
    if (workflow.aborted || controls.has(workflow)) return;
    controls.add(workflow);
    let actor = workflow.actor;
    if (workflow.activity.id === "steedBindBond001") return bind(actor);
    if (workflow.activity.id === "steedRefresh0001") return refresh(actor, workflow.token);
    if (workflow.activity.id === "steedMount000001") return toggleMount(actor, workflow.token);
    if (workflow.activity.id === "steedFreeCast001") return freeCast(workflow);
}

export async function maintainAtTurn(trigger) {
    let token = trigger.token?.document;
    let subject = token?.actor;
    if (!subject) return;
    let {paladin, steed} = await pair(subject);
    if (!steed) return;
    if (health(steed).value <= 0 || dead(paladin)) return dismissWhenNeeded(subject);
    if (!active(steed)) return;
    if (subject === paladin) await syncProfile(paladin, steed);
    await setInitiative(paladin, steed, token.parent);
}

export async function resetPowers(subject) {
    let {steed} = await pair(subject);
    if (!steed) return;
    let updates = Object.values(forms).map(form => itemBy(steed, form.power))
        .filter(item => item?.system.uses.spent > 0).map(item => ({_id: item.id, "system.uses.spent": 0}));
    if (updates.length) await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(steed, "Item", updates);
}

function checkSteedAfterUpdate(actor) {
    if (!game.users.activeGM?.isSelf) return;
    let role = state(actor).role;
    if (role === "steed" ? !state(actor).manifested || health(actor)?.value > 0 : role !== "paladin" || !dead(actor)) return;
    void dismissWhenNeeded(actor).catch(error => console.error("Faithful Steed state check", error));
}

Hooks.on("updateActor", (actor, change) => {
    let attributes = change.system?.attributes;
    if (attributes?.hp?.value === 0 || attributes?.death?.failure >= 3) checkSteedAfterUpdate(actor);
});
Hooks.on("createActiveEffect", effect => {
    if (effect.parent?.documentName === "Actor" && effect.statuses.has("dead")) checkSteedAfterUpdate(effect.parent);
});

keepCompanionOptions("faithfulSteedSpell", "faithfulSteedLifeBond", "faithfulSteedSlam",
    "faithfulSteedFeyStep", "faithfulSteedHealingTouch", "faithfulSteedFellGlare");

registerItemMacros({
    identifier: "mmmFaithfulSteedLifeBond", name: "Life Bond",
    combat: [
        {pass: "turnStart", priority: 50, macro: ({trigger}) => maintainAtTurn(trigger)}
    ]
});
