import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {sceneFeet} from "../items/shared/placement-resources.mjs?mmm=2fbf96c57a942fd1079a";
import {ask, buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=2fbf96c57a942fd1079a";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=2fbf96c57a942fd1079a";

function transferable(entry) {
    return Number.isInteger(entry.system.quantity) && entry.system.quantity > 0 && !entry.system.container &&
        ["weapon", "equipment", "tool", "consumable", "loot"].includes(entry.type) && entry.system.type?.value !== "natural";
}

function manualDisarm() {
    ui.notifications.warn("Resolve the Tentacle Lash disarm manually with the GM.");
}

async function disarm(caster, victim, name, valid) {
    if (!valid()) return manualDisarm();
    let owner = promptSession(victim, valid);
    if (victim.type === "npc") owner.userId = game.users.activeGM?.id;
    let authorized = (session, actor) => ownsActor(game.users.get(session.userId), actor);
    if (!authorized(owner, victim)) return manualDisarm();
    let candidates = victim.items.filter(transferable).map(entry => ({
        entry, label: entry.name, quantity: entry.system.quantity, equipped: entry.system.equipped
    }));
    let current = ({entry, label, quantity, equipped}) => victim.items.get(entry.id) === entry && transferable(entry) &&
        entry.name === label && entry.system.quantity === quantity && entry.system.equipped === equipped;
    let inputs = [];
    let actions = [{name: "none", label: "No Held Items"}, {name: "manual", label: "Resolve Manually"}];
    if (candidates.length) {
        inputs.push(["checkbox", candidates.map(({label}, index) => ({label, name: "held" + index})), {displayAsRows: true}]);
        actions.unshift({name: "confirm", label: "Confirm Held Items"});
    }
    inputs.push(["button", actions, {displayAsRows: true}]);
    let privatePrompt = {rollMode: "gmroll"};
    let answer = await ask(owner, {
        title: "Tentacle Lash · Held Items",
        content: `<p>${name} failed the save. ${candidates.length
            ? "Check every item currently held. The caster can choose one copy from the checked items."
            : "There are no transferable items in the inventory."}</p><p>If a held object is missing, choose Resolve Manually.</p>`,
        inputs
    }, privatePrompt);
    if (!authorized(owner, victim)) return manualDisarm();
    if (answer?.buttons === "none") return ui.notifications.info("Tentacle Lash found no held items to seize.");
    if (answer?.buttons !== "confirm") return manualDisarm();
    let held = candidates.filter((row, index) => answer["held" + index] === true);
    if (!held.length || !held.every(current)) return manualDisarm();
    let selected = held[0];
    let chooser;
    if (held.length > 1) {
        chooser = promptSession(caster, valid);
        if (!authorized(chooser, caster)) return manualDisarm();
        let choices = held.map(({label}, index) => [label, "take" + index]);
        choices.push(["Resolve Manually", "manual"]);
        let choice = await buttons(chooser, "Tentacle Lash · Disarm", `<p>Choose one item to take from ${name}.</p>`, choices, privatePrompt);
        selected = held.find((row, index) => choice === "take" + index);
    }
    if (!selected) return manualDisarm();
    let ready = () => valid() && authorized(owner, victim) && (!chooser || authorized(chooser, caster)) && current(selected);
    if (!ready()) return manualDisarm();
    let {entry, quantity} = selected;
    let copy = entry.toObject();
    delete copy._id;
    delete copy._stats;
    copy.folder = null;
    copy.system.quantity = 1;
    if ("equipped" in copy.system) copy.system.equipped = false;
    if ("attuned" in copy.system) copy.system.attuned = false;
    let {genericUtils} = chrisPremades.utils;
    let taken;
    try {
        [taken] = await genericUtils.createEmbeddedDocuments(caster, "Item", [copy]);
        if (!taken || caster.items.get(taken.id) !== taken) return manualDisarm();
        if (!ready() || taken.system.quantity !== 1) return undoDisarm(caster, taken);
        if (quantity === 1) await genericUtils.remove(entry);
        else await genericUtils.update(entry, {"system.quantity": quantity - 1});
    } catch (error) {
        console.error("Tentacle Lash transfer failed", error);
        if (!taken) return manualDisarm();
    }
    let remaining = victim.items.get(entry.id);
    if (quantity === 1 ? !remaining : remaining === entry && remaining.system.quantity === quantity - 1) return;
    await undoDisarm(caster, taken);
}

async function undoDisarm(caster, taken) {
    try {
        await chrisPremades.utils.genericUtils.remove(taken);
    } catch (error) {
        console.error("Tentacle Lash rollback failed", error);
    }
    if (caster.items.has(taken.id)) return ui.notifications.error("Tentacle Lash could not undo the transfer. Check both inventories with the GM.");
    manualDisarm();
}

export function guardLash({activity}) {
    let state = activity.item.flags["chris-premades"]?.tentacleLash;
    if (!state) return;
    let concentration = fromUuidSync(state.concentration);
    let combat = game.combat;
    if (!concentration?.active || (combat?.started && (combat.combatant?.actor?.uuid !== activity.actor.uuid ||
        state.usedTurn === [combat.id, combat.round, combat.turn].join(".")))) {
        ui.notifications.warn("Tentacle Lash needs active concentration and an available action on your turn.");
        return true;
    }
}

export async function resolveLash({workflow}) {
    if (workflow.aborted || workflow.tentacleLashResolved) return;
    workflow.tentacleLashResolved = true;
    let item = workflow.item;
    let state = item.flags["chris-premades"]?.tentacleLash;
    let combat = game.combat;
    let turn = combat?.started ? [combat.id, combat.round, combat.turn].join(".") : null;
    let dc = state?.dc ?? chrisPremades.utils.itemUtils.getSaveDC(item);
    if (!state) {
        let concentration = chrisPremades.utils.effectUtils.getConcentrationEffect(workflow.actor, item);
        if (concentration) {
            let attack = item.system.activities.get("damageTentaLashI").toObject();
            let level = chrisPremades.utils.workflowUtils.getCastLevel(workflow);
            attack.name = "Tentacle Lash";
            attack.activation = {type: "action", value: 1, override: true};
            attack.duration = {units: "inst", override: true, concentration: false};
            attack.consumption = {spellSlot: false, targets: []};
            attack.attack.ability = item.abilityMod || "spellcasting";
            attack.damage.parts[0].number = 5 + Math.max(0, level - 4);
            attack.damage.parts[0].scaling = {mode: "", number: null};
            let flags = item.flags["chris-premades"];
            let source = {name: "Tentacle Lash (Sustained)", type: "feat", img: item.img,
                system: {identifier: "tentacle-lash-sustained", activities: {[attack._id]: attack}},
                flags: {dnd5e: {dependentOn: concentration.uuid}, "chris-premades": {
                    macros: flags.macros, embeddedMacros: flags.embeddedMacros, tentacleLash: {concentration: concentration.uuid, dc, usedTurn: turn}
                }}};
            await chrisPremades.utils.genericUtils.createEmbeddedDocuments(workflow.actor, "Item", [source]);
        } else ui.notifications.warn("Tentacle Lash could not find concentration to grant its sustained attack.");
    } else if (turn) {
        await chrisPremades.utils.genericUtils.update(item, {"flags.chris-premades.tentacleLash.usedTurn": turn});
    }
    if (workflow.activity.type !== "attack" || !workflow.attackRoll || workflow.hitTargets.size !== 1) return;
    let target = workflow.hitTargets.first();
    if (!target?.actor || !(chrisPremades.utils.actorUtils.getSize(target.actor) <= 4)) return;
    let caster = workflow.actor, source = workflow.token, victim = target.actor, scene = target.document.parent;
    let present = (token, actor) => scene?.tokens.get(token.id) === token.document && token.actor === actor;
    let validDisarm = () => !workflow.aborted && workflow.actor === caster && caster !== victim && workflow.token === source &&
        workflow.hitTargets.size === 1 && workflow.hitTargets.has(target) && canvas.scene === scene && present(target, victim) &&
        (source?.id ? present(source, caster) : fromUuidSync(caster.uuid) === caster);
    let result = await MidiQOL.socket().executeAsUser("rollAbility", chrisPremades.utils.socketUtils.firstOwner(target, true), {
        saveDetails: {actorUuid: target.document.uuid, rollType: "save", rollAbilities: ["str"], rollDC: dc,
            isMagicSave: true, saveItemUuid: item.uuid, workflowId: workflow.id},
        displayOptions: {chatMessage: true, showTargetDC: true}
    });
    let roll = result?.[0] ?? result;
    if (!Number.isFinite(roll?.total) || roll.total >= dc) return;

    let choose = (title, content, buttons) => foundry.applications.api.DialogV2.wait({
        window: {title}, modal: false,
        content: `<section style="padding:12px;background:#183239;color:#f1e5df;border-left:4px solid #c78491">${content}</section>`,
        buttons: [...buttons, {action: "cancel", label: "Release", default: true}]
    });
    let name = foundry.utils.escapeHTML(target.name);
    let rider = await choose("Tentacle Lash", `Your tentacle has caught <strong>${name}</strong>. Choose one effect.`, [
        {action: "prone", label: "Knock prone"}, {action: "shove", label: "Shove 5 feet"}, {action: "disarm", label: "Seize a held item"}]);
    if (!target.document.parent?.tokens.has(target.id)) return;
    if (rider === "prone") {
        if (!target.actor.statuses.has("prone") && !chrisPremades.utils.actorUtils.checkTrait(target.actor, "ci", "prone")) {
            let prone = await ActiveEffect.implementation.fromStatusEffect("prone");
            await chrisPremades.utils.effectUtils.createEffect(target.actor, {...prone.toObject(), origin: item.uuid}, {animate: false});
        }
    } else if (rider === "shove") {
        let directions = ["East", "Southeast", "South", "Southwest", "West", "Northwest", "North", "Northeast"];
        let direction = await choose("Tentacle Lash · Shove", `Choose where to shove ${name}.`,
            directions.map((label, index) => ({action: String(index), label})));
        let index = directions.findIndex((_, index) => String(index) === direction);
        if (index < 0 || !target.document.parent?.tokens.has(target.id)) return;
        let ray = foundry.canvas.geometry.Ray.fromAngle(target.center.x, target.center.y, index * Math.PI / 4, canvas.dimensions.size);
        let distance;
        try {
            distance = sceneFeet(scene, 5);
        } catch {
            return ui.notifications.warn("Move the target 5 feet manually in this scene.");
        }
        await chrisPremades.utils.tokenUtils.moveTokenAlongRay(target, ray, distance);
    } else if (rider === "disarm") {
        await disarm(caster, victim, name, validDisarm);
    }
}

registerItemMacros({identifier: "mmmTentacleLash", name: "Tentacle Lash", midi: {item: [
    {pass: "preTargeting", priority: 50, macro: guardLash}, {pass: "rollFinished", priority: 50, macro: resolveLash}]}});
