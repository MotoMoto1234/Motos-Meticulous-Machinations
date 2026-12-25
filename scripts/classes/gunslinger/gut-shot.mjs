import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {confirmed} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {attachGrantedItem} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {animate, config, counterMage, feature, moduleId, rangedAttack, turn} from "./risk.mjs?mmm=4f20b322f76d35425579";

let templateUuid = "Compendium." + moduleId + ".machinations-granted-items.Item.MMMDislodgeShot1";
let prompted = new WeakMap();
let pending = new WeakMap();
let concentration = {
    key: "flags.midi-qol.disadvantage.concentration", mode: 0,
    value: "(attributes.concentration?.ability || \"con\") === \"con\"", priority: 20
};
let restrictions = "<p>Antimagic Shot prevents spellcasting and the Magic action. Constitution saves to maintain Concentration have disadvantage.</p>";

function eligible(actor) {
    if (!["character", "npc"].includes(actor?.type)) return false;
    let {actorUtils} = chrisPremades.utils;
    return actorUtils.getSize(actor) <= 3 && actorUtils.typeOrRace(actor) !== "object";
}

async function lodge(item, target, template, workflow, counter) {
    let {effectUtils, genericUtils} = chrisPremades.utils;
    let actor = target.actor;
    let grant = template.toObject();
    delete grant._id;
    grant.system.type.value = actor.type === "npc" ? "monster" : "class";
    grant.flags["tidy5e-sheet"] = {"action-filter-override": true, actionSection: "action"};
    let effect = await effectUtils.createEffect(actor, {
        name: "Gut Shot · Lodged Projectile", img: item.img, origin: item.uuid, transfer: false,
        duration: {seconds: 60}, description: "<p>Replace one attack with Dislodge Projectile to end Gut Shot.</p>" + (counter ? restrictions : ""),
        changes: [
            {key: "system.attributes.movement.all", mode: 0, value: "/2", priority: 40},
            {key: "flags.midi-qol.disadvantage.attack.all", mode: 0, value: "1", priority: 20},
            ...(counter ? [{...concentration}] : [])
        ],
        flags: {dae: {stackable: "noneNameOnly"}, [moduleId]: {
            gutShot: true, antimagicShot: !!counter, promptAtTurnStart: config(item, "promptAtTurnStart") !== false
        }}
    }, {animate: false});
    if (!effect) return;
    grant.flags.dnd5e = {dependentOn: effect.uuid};
    let action = await attachGrantedItem(actor, grant, effect);
    if (!action || !actor.effects.has(effect.id)) {
        if (action && actor.items.has(action.id)) await genericUtils.remove(action);
        if (actor.effects.has(effect.id)) await genericUtils.remove(effect);
        return ui.notifications.warn("Gut Shot could not grant Dislodge Projectile.");
    }
    void animate(item, workflow.token, target, workflow);
    if (counter) void animate(counter, workflow.token, target, workflow);
    return effect;
}

async function applyShot(workflow, item, counter, early) {
    if (!item || workflow.aborted || !workflow.attackRoll || !workflow.isCritical) return;
    let targets = new Map();
    for (let target of confirmed(workflow)) {
        if (target.actor) targets.set(target.actor.uuid, target);
    }
    if (!targets.size) return;
    let weapon = rangedAttack(workflow);
    let template;
    for (let target of targets.values()) {
        if (workflow.aborted) return;
        let actor = target.actor;
        let fresh = weapon && eligible(actor);
        let lodged = counter && actor.effects.find(e => e.flags[moduleId]?.gutShot && e.active && (e.duration.remaining ?? 1) > 0);
        let refresh = early && fresh && lodged;
        if (!claim(workflow, (refresh ? "refreshGutShot:" : "gutShot:") + actor.uuid)) continue;
        let effect, previous;
        if (fresh && !refresh) {
            template ??= await fromUuid(templateUuid);
            if (!template) return ui.notifications.warn("Gut Shot requires Dislodge Projectile in Machinations Granted Items.");
            effect = await lodge(item, target, template, workflow, counter);
        } else if (lodged && (refresh || lodged.origin === item.uuid) && !lodged.flags[moduleId].antimagicShot) {
            effect = lodged;
            previous = {changes: effect.toObject().changes, description: effect.description, ["flags." + moduleId + ".antimagicShot"]: false};
            await chrisPremades.utils.genericUtils.update(effect, {
                changes: [...previous.changes, {...concentration}], description: previous.description + restrictions,
                ["flags." + moduleId + ".antimagicShot"]: true
            });
            if (!refresh) void animate(counter, workflow.token, target, workflow);
        }
        if (effect && early) {
            if (!pending.has(workflow)) pending.set(workflow, []);
            pending.get(workflow).push({effect, previous});
            if (workflow.aborted) await undoShot(workflow);
        }
    }
}

async function undoShot(workflow, keep) {
    let shots = pending.get(workflow);
    if (!shots) return;
    pending.delete(workflow);
    let {genericUtils} = chrisPremades.utils;
    for (let {effect, previous} of shots) {
        if (keep?.has(effect.parent.uuid) || !effect.parent.effects.has(effect.id)) continue;
        if (previous) await genericUtils.update(effect, previous);
        else await genericUtils.remove(effect);
    }
}

Hooks.on("midi-qol.preAbort", workflow => {
    if (pending.has(workflow)) return undoShot(workflow);
});
Hooks.on("midi-qol.preCleanup", workflow => {
    if (!pending.has(workflow)) return;
    let keep = !workflow.aborted && workflow.isCritical ? new Set([...confirmed(workflow)].map(t => t.actor?.uuid)) : null;
    return undoShot(workflow, keep);
});

export function antimagicShot({workflow, trigger}) {
    if (workflow.aborted || !workflow.attackRoll || !workflow.isCritical) return;
    return applyShot(workflow, feature(workflow.actor, "gutShot"), trigger.entity, true);
}

function gutShot({workflow, trigger}) {
    if (workflow.aborted || !workflow.attackRoll || !workflow.isCritical) return;
    return applyShot(workflow, trigger.entity, counterMage(workflow.actor), false);
}

function wound({actor, item}) {
    let owned = actor?.items.get(item.id);
    let uuid = owned?.flags[moduleId]?.grantEffect;
    if (!uuid || owned.flags.dnd5e?.dependentOn !== uuid) return;
    return actor.effects.find(effect => effect.uuid === uuid && effect.flags[moduleId]?.gutShot);
}

function promptEnabled(effect) {
    let source = chrisPremades.utils.effectUtils.getOriginItemSync(effect);
    return (source && config(source, "promptAtTurnStart")) ?? effect.flags[moduleId].promptAtTurnStart;
}

async function turnStart({trigger}) {
    let item = trigger.entity;
    let actor = item.actor;
    let effect = wound({actor, item});
    if (!effect?.active || (effect.duration.remaining ?? 1) <= 0) return;
    let stamp = turn();
    let combatant = game.combat?.combatant;
    if (!stamp || !combatant?.token || prompted.get(effect) === stamp || trigger.currentRound !== game.combat.round ||
        trigger.currentTurn !== game.combat.turn || combatant?.actor?.uuid !== actor.uuid) return;
    let valid = () => turn() === stamp && game.combat.combatant?.id === combatant.id &&
        wound({actor, item}) === effect && effect.active && (effect.duration.remaining ?? 1) > 0 &&
        promptEnabled(effect) && !MidiQOL.checkIncapacitated(actor, false);
    let activity = item.system.activities.get("GutShotDislodge1");
    if (!activity || !valid()) return;
    prompted.set(effect, stamp);
    let session = promptSession(actor, valid);
    let controller = new AbortController();
    let cancel = () => { if (!valid()) controller.abort(); };
    let listeners = ["updateCombat", "deleteCombat", "deleteActiveEffect", "deleteItem"].map(event =>
        [event, Hooks.on(event, cancel)]);
    try {
        let name = foundry.utils.escapeHTML(combatant.name ?? actor.name);
        let choice = await buttons(session, "Gut Shot · Start of Turn",
            `<h3><small>GUT SHOT &nbsp; ✦ &nbsp; START OF TURN</small>${name}</h3>
            <p>A projectile is lodged in you. Your <strong>speed is halved</strong> and you have <strong>disadvantage on attack rolls</strong>.</p>
            ${effect.flags[moduleId].antimagicShot ? restrictions : ""}
            <aside>Replace <strong>one attack</strong> to end all penalties. No check is required.</aside>
            <p>If you leave it in, you can still use Dislodge Projectile from Actions.</p>`,
            [["Dislodge Projectile · 1 attack", "dislodge", {image: item.img}], ["Leave it in", "leave"]],
            {presentation: effect.flags[moduleId].antimagicShot ? "counterMage" : "gutShot", signal: controller.signal});
        if (choice !== "dislodge" || !valid()) return;
        await MidiQOL.completeActivityUse(activity, {consume: false, midiOptions: {
            asUser: session.userId, ignoreUserTargets: true, targetUuids: [combatant.token.uuid],
            workflowOptions: {targetConfirmation: "none"}
        }}, {configure: false});
    } finally {
        for (let [event, listener] of listeners) Hooks.off(event, listener);
    }
}

function validateDislodge({workflow}) {
    return !wound(workflow);
}

async function dislodge({workflow}) {
    if (workflow.aborted || !claim(workflow, "dislodgeProjectile")) return;
    let effect = wound(workflow);
    if (effect) await chrisPremades.utils.genericUtils.remove(effect);
}

registerItemMacros({identifier: "gutShot", name: "Gut Shot", version: "1.1",
    midi: {actor: [{pass: "rollFinished", priority: 50, macro: gutShot}]}});
registerItemMacros({identifier: "dislodgeProjectile", name: "Dislodge Projectile", version: "1.0",
    combat: [{pass: "turnStart", priority: 50, macro: turnStart}],
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: validateDislodge},
        {pass: "rollFinished", priority: 50, macro: dislodge}
    ]}});
