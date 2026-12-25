import "./chronal-clock.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {failed, roll, warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {active, change, claim, state, update} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {identifier, moduleId} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

let haste = "ChronalHaste0001";
let slow = "ChronalSlow00001";
let spellEffects = "mmmChronalSpellEffects";
let casts = new WeakMap();
let delayed = new Map();
let release = new WeakMap();
let ended = new WeakSet();
let speeds = ["walk", "fly", "swim", "climb", "burrow"];
let reactions = "flags.midi-qol.actions.reactionsMax";

function linked(activity) {
    if (activity?.item?.type !== "spell") return;
    let cast = activity.item.system.linkedActivity;
    if (identifier(cast?.item) === "chronalSphere" && [haste, slow].includes(cast.id)) return cast;
}

function unavailable(cast, activity) {
    if (!cast.item.system.equipped) return "Equip the Chronal Sphere before casting.";
    if (cast.uses.spent >= 1) return "This sphere has already cast " + cast.name + ".";
    if (cast.id === slow && activity.type !== "save") return "Use Slow's saving throw activity to cast from the sphere.";
}

function prepare({workflow}) {
    let cast = linked(workflow.activity);
    if (!cast || workflow.aborted) return;
    let error = unavailable(cast, workflow.activity);
    if (error) return warn(error);
    if (cast.id === haste && workflow.targets.size !== 1) return warn("Choose one willing creature for Haste.");
    casts.set(workflow, cast);
}

Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    let cast = linked(activity);
    if (!cast) return;
    let row = updates.item.find(entry => entry._id === cast.item.id);
    let error = unavailable(cast, activity);
    if (error || row?.["system.activities." + cast.id]?.uses?.spent !== 1) {
        warn(error ?? "Casting from the Chronal Sphere requires its unused spell charge.");
        return false;
    }
    if (usage.concentration) {
        usage.concentration.begin = false;
        usage.concentration.end = null;
    }
    if (usage.workflow?.deferredConcentration) usage.workflow.deferredConcentration = undefined;
});

function additions(fast) {
    let changes = [change("system.attributes.ac.bonus", fast ? "2" : "-2", 2),
        ...speeds.map(speed => change("system.attributes.movement." + speed, fast ? 2 : 0.5, 1))];
    if (fast) changes.push(change("flags.midi-qol.advantage.save.dex", "1", 0));
    else changes.push(change("system.abilities.dex.bonuses.save", "-2", 0), change(reactions, 0),
        change("flags.midi-qol.OverTime", "turn=end,label=Slow,rollType=save,saveAbility=wis,saveDC=18,saveMagic=true,saveCount=1,allowIncapacitated=true", 0));
    return changes;
}

function scripted(doc) {
    let flags = doc.flags;
    let macros = flags["chris-premades"]?.macros;
    return macros?.midi?.item?.length || macros?.midi?.actor?.length || macros?.combat?.length ||
        macros?.effect?.length || flags["midi-qol"]?.onUseMacroName || flags["chris-premades"]?.embeddedMacros?.length ||
        doc.changes?.some(c => c.key.startsWith("macro.") || c.key.includes("OverTime"));
}

async function supplement(actor, spell, fast) {
    let owned = actor.effects.filter(e => e.active && (e.origin === spell.uuid || e.origin?.startsWith(spell.uuid + ".")));
    if (owned.some(scripted)) return;
    let effect = owned.find(e => e.changes.some(c => c.key === "system.attributes.ac.bonus")) ?? owned[0];
    let existing = owned.flatMap(e => e.changes);
    let missing = additions(fast).filter(c => !existing.some(change => change.key === c.key));
    let macros = {midi: {actor: [spellEffects]}};
    if (fast) macros.effect = [spellEffects];
    let kind = fast ? "haste" : "slow";
    if (effect) {
        let changes = {["flags." + moduleId + ".chronalSpell"]: kind, "flags.chris-premades.macros.midi.actor": [spellEffects]};
        if (fast) changes["flags.chris-premades.macros.effect"] = [spellEffects];
        if (missing.length) changes.changes = [...effect.toObject().changes, ...missing];
        if (!effect.duration.seconds && !effect.duration.rounds && !effect.duration.turns) changes["duration.seconds"] = 60;
        await update(effect, changes);
    } else {
        await chrisPremades.utils.effectUtils.createEffect(actor, {
            name: spell.name, img: spell.img, transfer: false, origin: spell.uuid, duration: {seconds: 60},
            changes: missing, flags: {[moduleId]: {chronalSpell: kind}, "chris-premades": {macros}}
        }, {animate: false});
    }
}

async function finish({workflow}) {
    let cast = casts.get(workflow);
    casts.delete(workflow);
    if (!cast || workflow.aborted) return;
    let item = cast.item;
    if ([haste, slow].every(id => item.system.activities.get(id).uses.spent >= 1))
        ui.notifications.info("Both spells are spent. The Chronal Sphere still keeps time.");
    let spell = workflow.item;
    if (scripted(spell) || spell.system.activities.some(a => a.isOverTimeFlag) ||
        spell.effects.some(e => e.type !== "enchantment" && scripted(e))) return;
    let fast = cast.id === haste;
    let targets = fast ? workflow.targets : failed(workflow);
    let actors = new Set(Array.from(targets, token => token.actor).filter(Boolean));
    for (let actor of actors) await supplement(actor, spell, fast);
}

async function lethargy({trigger: {entity: effect}}) {
    if (state(effect).chronalSpell !== "haste" || ended.has(effect)) return;
    ended.add(effect);
    let combat = game.combat?.started && effect.parent.inCombat;
    let changes = speeds.map(key => ({...change("system.attributes.movement." + key, 0), priority: 60}));
    changes.push({...change(reactions, 0), priority: 60}, {...change("flags.midi-qol.actions.bonusActionsMax", 0), priority: 60});
    await chrisPremades.utils.effectUtils.createEffect(effect.parent, {
        name: "Haste · Lethargy", img: effect.img, origin: effect.origin, transfer: false, changes,
        duration: combat ? {} : {seconds: 6},
        flags: {dae: {stackable: "noneNameOnly", specialDuration: combat ? ["turnEnd", "combatEnd"] : []},
            [moduleId]: {chronalSpell: "lethargy"}, "chris-premades": {macros: {midi: {actor: [spellEffects]}}}}
    }, {animate: false});
}

function current(workflow) {
    let combat = game.combat;
    if (combat?.started && combat.combatant?.tokenId === workflow.token?.id)
        return [combat.id, combat.round, combat.turn].join("/");
}

function budget(effect, turn) {
    let used = state(effect).chronalTurn;
    return used?.turn === turn ? used : {turn};
}

function restrict({workflow, trigger: {entity: effect}}) {
    let kind = state(effect).chronalSpell;
    if (!kind || workflow.workflowOptions?.isOverTime || !active(effect, workflow.actor)) return;
    let type = workflow.activity.activation.type;
    if (kind !== "haste" && type?.startsWith("reaction")) return warn("You cannot take reactions while affected by " + effect.name + ".");
    if (kind === "lethargy" && ["action", "bonus"].includes(type)) return warn("Haste lethargy prevents this action.");
    let turn = current(workflow);
    if (!turn) return;
    let used = budget(effect, turn);
    if (kind === "slow") {
        if (["action", "bonus"].includes(type) && used.action) return warn("Slow allows one action or one bonus action on your turn.");
        if (workflow.activity.hasAttack && used.attack) return warn("Slow allows only one attack on your turn.");
    }
    if (kind === "haste" && type === "action" && !used.action) {
        let eligible = (workflow.activity.hasAttack && (workflow.item.type === "weapon" || workflow.activity.attack?.type?.classification === "weapon")) ||
            ["dash", "disengage", "hide", "use-an-object", "utilize"].includes(workflow.item.system.identifier);
        if (eligible && !workflow.actor.getFlag("midi-qol", "actions")?.action) release.set(workflow, {effect, turn});
    }
}

async function record({workflow, trigger: {entity: effect}}) {
    let turn = current(workflow);
    if (!turn || workflow.aborted || workflow.workflowOptions?.isOverTime || !active(effect, workflow.actor) || !claim(workflow, effect.uuid)) return;
    let type = workflow.activity.activation.type;
    let action = ["action", "bonus"].includes(type);
    if (!action && !workflow.activity.hasAttack) return;
    if (state(effect).chronalSpell === "haste" && type !== "action") return;
    let used = {...budget(effect, turn)};
    if (action) used.action = true;
    if (workflow.activity.hasAttack) used.attack = true;
    await update(effect, {["flags." + moduleId + ".chronalTurn"]: used});
}

Hooks.on("midi-qol.preCleanup", async workflow => {
    let refund = release.get(workflow);
    release.delete(workflow);
    delayed.get(workflow)?.resume(false);
    if (!refund || workflow.aborted || current(workflow) !== refund.turn || !active(refund.effect, workflow.actor)) return;
    if (budget(refund.effect, refund.turn).action && workflow.actor.getFlag("midi-qol", "actions")?.action)
        await MidiQOL.removeActionUsed(workflow.actor);
});

Hooks.on("midi-qol.prePreambleComplete", async workflow => {
    if (workflow.aborted || workflow.workflowOptions?.isOverTime || workflow.item?.type !== "spell" || workflow.activity.activation.type !== "action") return;
    let turn = current(workflow);
    if (!turn) return;
    let effect = workflow.actor.effects.find(e => e.active && state(e).chronalSpell === "slow");
    if (!effect || !claim(workflow, "chronalDelay")) return;
    if (await roll("1d20", "Slow · Spell delay on 11 or higher", workflow.actor) < 11) return;
    let combat = game.combat;
    let id = combat.combatant?.id;
    if (turn !== current(workflow) || workflow.aborted || !active(effect, workflow.actor)) return;
    await update(effect, {["flags." + moduleId + ".chronalTurn"]: {...budget(effect, turn), action: true}});
    if (turn !== current(workflow) || workflow.aborted) return;
    ui.notifications.info("Slow delays " + workflow.item.name + " until the start of your next turn. Completing it takes your action.");
    let complete = await new Promise(resume => delayed.set(workflow, {combat, id, resume}));
    delayed.delete(workflow);
    if (complete && !workflow.aborted && current(workflow) && !MidiQOL.checkIncapacitated(workflow.actor, false, false)) {
        if (active(effect, workflow.actor))
            await update(effect, {["flags." + moduleId + ".chronalTurn"]: {turn: current(workflow), action: true}});
        return;
    }
    workflow.aborted = true;
    ui.notifications.warn("The delayed spell could not be completed.");
    return false;
});

Hooks.on("combatTurnChange", (combat, previous, current) => {
    for (let pending of delayed.values()) {
        if (pending.combat !== combat || pending.id !== current.combatantId) continue;
        if (current.round > previous.round || (current.round === previous.round && current.turn > previous.turn)) pending.resume(true);
    }
});
Hooks.on("deleteCombat", combat => {
    for (let pending of delayed.values()) if (pending.combat === combat) pending.resume(false);
});
Hooks.on("updateCombat", combat => {
    if (!combat.started || !combat.isActive)
        for (let pending of delayed.values()) if (pending.combat === combat) pending.resume(false);
});
Hooks.on("deleteCombatant", combatant => {
    for (let pending of delayed.values()) if (pending.combat === combatant.parent && pending.id === combatant.id) pending.resume(false);
});

registerItemMacros({
    identifier: "mmmChronalSphereSpells", name: "Chronal Sphere",
    midi: {actor: [
        {pass: "preItemRoll", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: finish}
    ]}
});

registerItemMacros({
    identifier: spellEffects, name: "Chronal Sphere · Spell effects",
    effect: [{pass: "deleted", priority: 50, macro: lethargy}],
    midi: {actor: [
        {pass: "preItemRoll", priority: 30, macro: restrict},
        {pass: "rollFinished", priority: 50, macro: record}
    ]}
});
